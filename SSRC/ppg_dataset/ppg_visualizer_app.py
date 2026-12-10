"""Interactive PPG Video Analyzer Web App for NovaCare & FIT.IUH SSRC.

Visualizes step-by-step contact camera PPG processing:
1. Video player with central 50% ROI overlay + synchronized time cursor
2. Raw optical intensity traces (Red / Green / Blue)
3. Zero-phase 6th-order Butterworth bandpass (0.7-3.5 Hz) + systolic peaks & IBI
4. Zero-padded FFT power spectrum + Spectral-Concentration SQI window (+-0.15 Hz)
5. Sliding-window (8 s) BPM & SQI timeline + Batch 15-video Quality Gate simulator
"""

from __future__ import annotations

import csv
import mimetypes
import os
import re
import socket
import threading
import time
import webbrowser
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from flask import Flask, Response, jsonify, request
from scipy import signal
from werkzeug.utils import secure_filename

BASE_DIR = Path(__file__).resolve().parent
CSV_PATH = BASE_DIR / "ket_qua_thuc_nghiem_thuc_te.csv"
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 250 * 1024 * 1024  # 250 MB max upload

# In-memory cache: video_id -> extracted RGB traces & metadata
_TRACE_CACHE: dict[str, dict[str, Any]] = {}
_CACHE_LOCK = threading.Lock()
_UPLOADED_REFS: dict[str, float | None] = {}


def load_dataset_catalog() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if CSV_PATH.exists():
        with open(CSV_PATH, encoding="utf-8") as f:
            for idx, row in enumerate(csv.DictReader(f), start=1):
                items.append({
                    "id": row["filename"],
                    "index": idx,
                    "filename": row["filename"],
                    "category": row["category"],
                    "condition": row["condition"],
                    "bpm_ref": float(row["bpm_ref"]),
                    "spo2": float(row["spo2"]),
                    "bpm_fft_csv": float(row["bpm_fft"]),
                    "bpm_peak_csv": float(row["bpm_peak"]),
                    "source": "dataset",
                })
    # Also include uploaded files
    if UPLOAD_DIR.exists():
        for p in sorted(UPLOAD_DIR.iterdir()):
            if p.is_file() and p.suffix.lower() in {".mp4", ".mov", ".avi", ".mkv", ".webm"}:
                vid_id = f"uploads/{p.name}"
                items.append({
                    "id": vid_id,
                    "index": len(items) + 1,
                    "filename": p.name,
                    "category": "Uploaded",
                    "condition": f"Video người dùng tải lên ({p.name})",
                    "bpm_ref": _UPLOADED_REFS.get(vid_id),
                    "spo2": None,
                    "bpm_fft_csv": None,
                    "bpm_peak_csv": None,
                    "source": "upload",
                })
    return items


def resolve_video_path(video_id: str) -> Path | None:
    if video_id.startswith("uploads/"):
        name = Path(video_id).name
        p = (UPLOAD_DIR / name).resolve()
        if p.parent == UPLOAD_DIR.resolve() and p.exists():
            return p
        return None
    name = Path(video_id).name
    p = (BASE_DIR / name).resolve()
    if p.parent == BASE_DIR.resolve() and p.exists() and p.suffix.lower() in {".mp4", ".mov", ".avi", ".mkv", ".webm"}:
        return p
    return None


def extract_traces(video_id: str) -> dict[str, Any]:
    with _CACHE_LOCK:
        if video_id in _TRACE_CACHE:
            return _TRACE_CACHE[video_id]

    path = resolve_video_path(video_id)
    if path is None:
        raise FileNotFoundError(f"Video not found: {video_id}")

    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise RuntimeError(f"Cannot decode video: {video_id}")

    fps = float(cap.get(cv2.CAP_PROP_FPS) or 30.0)
    if np.isnan(fps) or fps <= 1.0:
        fps = 30.0

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)

    r_list, g_list, b_list = [], [], []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        h, w, _ = frame.shape
        width, height = w, h
        roi = frame[h // 4 : 3 * h // 4, w // 4 : 3 * w // 4]
        b_list.append(float(np.mean(roi[:, :, 0])))
        g_list.append(float(np.mean(roi[:, :, 1])))
        r_list.append(float(np.mean(roi[:, :, 2])))
    cap.release()

    if len(r_list) < 30:
        raise RuntimeError("Video quá ngắn (< 30 khung hình) để phân tích nhịp tim.")

    n_frames = len(r_list)
    times = np.arange(n_frames, dtype=np.float64) / fps
    data = {
        "video_id": video_id,
        "fps": fps,
        "width": width,
        "height": height,
        "n_frames": n_frames,
        "duration": n_frames / fps,
        "times": times,
        "red": np.asarray(r_list, dtype=np.float64),
        "green": np.asarray(g_list, dtype=np.float64),
        "blue": np.asarray(b_list, dtype=np.float64),
    }

    with _CACHE_LOCK:
        _TRACE_CACHE[video_id] = data
    return data


def run_ppg_pipeline(
    video_id: str,
    channel: str = "red",
    n_fft: int = 4096,
    sqi_thresh: float = 0.50,
    ref_bpm: float | None = None,
) -> dict[str, Any]:
    channel = channel.lower() if channel.lower() in {"red", "green", "blue"} else "red"
    n_fft = 1024 if n_fft == 1024 else 4096
    traces = extract_traces(video_id)
    fps: float = traces["fps"]
    times: np.ndarray = traces["times"]
    sig_raw: np.ndarray = traces[channel]

    # Match catalog reference if not passed
    if ref_bpm is None:
        for item in load_dataset_catalog():
            if item["id"] == video_id:
                ref_bpm = item["bpm_ref"]
                break

    nyq = 0.5 * fps
    low_hz, high_hz = 0.7, min(3.5, nyq * 0.95)
    b, a = signal.butter(3, [low_hz / nyq, high_hz / nyq], btype="band")

    sig_std = float(np.std(sig_raw))
    flat_signal = sig_std < 1e-6 or float(np.mean(sig_raw)) < 0.5

    if flat_signal:
        filtered = np.zeros_like(sig_raw)
    else:
        detrended = signal.detrend(sig_raw)
        filtered = signal.filtfilt(b, a, detrended)

    # Trim initial 1.5s filter/camera settle transient
    trim = min(int(1.5 * fps), max(0, len(filtered) - int(4 * fps)))
    seg = filtered[trim:]

    # FFT spectral analysis
    windowed = seg * np.hanning(len(seg))
    mag = np.abs(np.fft.rfft(windowed, n=n_fft))
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / fps)
    band_mask = (freqs >= 0.7) & (freqs <= 3.5)
    band_f = freqs[band_mask]
    band_mag = mag[band_mask]
    band_pow = band_mag ** 2

    max_mag = float(np.max(band_mag)) if len(band_mag) else 0.0
    total_pow = float(np.sum(band_pow)) if len(band_pow) else 0.0

    if max_mag > 0 and total_pow > 0:
        peak_idx = int(np.argmax(band_mag))
        f_peak = float(band_f[peak_idx])
        bpm_fft = 60.0 * f_peak
        sqi = float(np.sum(band_pow[np.abs(band_f - f_peak) <= 0.15]) / total_pow)
        norm_mag = (band_mag / max_mag).tolist()
    else:
        f_peak = 0.0
        bpm_fft = 0.0
        sqi = 0.0
        norm_mag = [0.0 for _ in band_f]

    # Time-domain systolic peak detection across full filtered signal (after trim)
    filt_std = float(np.std(seg)) if len(seg) else 0.0
    if filt_std > 1e-6 and not flat_signal:
        peaks_rel, _ = signal.find_peaks(
            seg,
            distance=max(1, int(fps * 0.42)),
            prominence=filt_std * 0.45,
        )
        peaks_idx = peaks_rel + trim
        if len(peaks_idx) >= 2:
            ibi_sec = np.diff(times[peaks_idx])
            valid_ibi = ibi_sec[(ibi_sec >= 60.0 / 210.0) & (ibi_sec <= 60.0 / 42.0)]
            bpm_peak = float(60.0 / np.mean(valid_ibi)) if len(valid_ibi) else 0.0
        else:
            bpm_peak = 0.0
    else:
        peaks_idx = np.array([], dtype=int)
        bpm_peak = 0.0

    # Sliding-window (8s window, 1s step) timeline for BPM & SQI
    win_len = int(8.0 * fps)
    step_len = max(1, int(1.0 * fps))
    sw_t, sw_bpm, sw_sqi = [], [], []
    if len(filtered) >= win_len and not flat_signal:
        for s_idx in range(0, len(filtered) - win_len + 1, step_len):
            w_seg = filtered[s_idx : s_idx + win_len]
            w_mag = np.abs(np.fft.rfft(w_seg * np.hanning(len(w_seg)), n=n_fft))
            w_bm = w_mag[band_mask]
            w_bp = w_bm ** 2
            w_tp = float(np.sum(w_bp))
            if w_tp > 0:
                p_i = int(np.argmax(w_bm))
                wf = float(band_f[p_i])
                w_sqi = float(np.sum(w_bp[np.abs(band_f - wf) <= 0.15]) / w_tp)
                sw_t.append(round(float(times[s_idx + win_len // 2]), 2))
                sw_bpm.append(round(wf * 60.0, 2))
                sw_sqi.append(round(w_sqi, 3))

    err_fft = round(abs(bpm_fft - ref_bpm), 2) if (ref_bpm is not None and bpm_fft > 0) else None
    pct_err = round(100.0 * err_fft / ref_bpm, 2) if (err_fft is not None and ref_bpm) else None

    return {
        "video_id": video_id,
        "channel": channel,
        "n_fft": n_fft,
        "sqi_thresh": sqi_thresh,
        "fps": round(fps, 2),
        "duration": round(float(traces["duration"]), 2),
        "n_frames": traces["n_frames"],
        "resolution": f"{traces['width']}x{traces['height']}",
        "flat_signal": flat_signal,
        "warning": (
            "Kênh màu được chọn có cường độ ~0 hoặc phẳng (ánh sáng bước sóng này bị mô ngón tay hấp thụ hết khi đo truyền qua đèn flash). Hãy dùng kênh Red."
            if flat_signal
            else None
        ),
        "channel_means": {
            "red": round(float(np.mean(traces["red"])), 2),
            "green": round(float(np.mean(traces["green"])), 2),
            "blue": round(float(np.mean(traces["blue"])), 2),
        },
        "metrics": {
            "bpm_fft": round(bpm_fft, 2),
            "f_peak_hz": round(f_peak, 4),
            "bpm_peak": round(bpm_peak, 2),
            "bpm_ref": ref_bpm,
            "error_fft": err_fft,
            "pct_error_fft": pct_err,
            "sqi": round(sqi, 3),
            "quality_gate": "PASS" if (not flat_signal and sqi >= sqi_thresh) else "REJECT",
            "systolic_peak_count": int(len(peaks_idx)),
        },
        "series": {
            "t": np.round(times, 3).tolist(),
            "red": np.round(traces["red"], 3).tolist(),
            "green": np.round(traces["green"], 3).tolist(),
            "blue": np.round(traces["blue"], 3).tolist(),
            "filtered": np.round(filtered, 4).tolist(),
            "trim_time": round(float(times[trim]) if trim < len(times) else 0.0, 3),
            "peaks_t": np.round(times[peaks_idx], 3).tolist() if len(peaks_idx) else [],
            "peaks_v": np.round(filtered[peaks_idx], 4).tolist() if len(peaks_idx) else [],
            "fft_bpm": np.round(band_f * 60.0, 2).tolist(),
            "fft_mag": np.round(norm_mag, 4).tolist(),
            "sliding_t": sw_t,
            "sliding_bpm": sw_bpm,
            "sliding_sqi": sw_sqi,
        },
    }


@app.route("/api/videos", methods=["GET"])
def api_videos():
    return jsonify({"videos": load_dataset_catalog()})


@app.route("/api/upload", methods=["POST"])
def api_upload():
    if "video" not in request.files:
        return jsonify({"error": "Không tìm thấy tệp video tải lên."}), 400
    f = request.files["video"]
    if not f or not f.filename:
        return jsonify({"error": "Tên tệp không hợp lệ."}), 400
    safe = secure_filename(f.filename) or "uploaded_video.mp4"
    ext = Path(safe).suffix.lower()
    if ext not in {".mp4", ".mov", ".avi", ".mkv", ".webm"}:
        return jsonify({"error": "Chỉ hỗ trợ định dạng MP4, MOV, AVI, MKV hoặc WebM."}), 400

    save_path = UPLOAD_DIR / safe
    f.save(str(save_path))
    vid_id = f"uploads/{safe}"
    with _CACHE_LOCK:
        _TRACE_CACHE.pop(vid_id, None)

    ref_str = request.form.get("bpm_ref", "").strip()
    ref_val = float(ref_str) if ref_str else None
    _UPLOADED_REFS[vid_id] = ref_val

    try:
        analysis = run_ppg_pipeline(vid_id, channel="red", n_fft=4096, sqi_thresh=0.50, ref_bpm=ref_val)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({"video_id": vid_id, "analysis": analysis})


@app.route("/api/analyze/<path:video_id>", methods=["GET"])
def api_analyze(video_id: str):
    channel = request.args.get("channel", "red")
    n_fft = int(request.args.get("nfft", "4096"))
    sqi_thresh = float(request.args.get("sqi_thresh", "0.50"))
    ref_raw = request.args.get("bpm_ref")
    ref_bpm = float(ref_raw) if ref_raw not in (None, "", "null") else None
    try:
        result = run_ppg_pipeline(video_id, channel=channel, n_fft=n_fft, sqi_thresh=sqi_thresh, ref_bpm=ref_bpm)
        return jsonify(result)
    except FileNotFoundError:
        return jsonify({"error": "Không tìm thấy video."}), 404
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/batch", methods=["GET"])
def api_batch():
    sqi_thresh = float(request.args.get("sqi_thresh", "0.50"))
    n_fft = int(request.args.get("nfft", "4096"))
    channel = request.args.get("channel", "red")
    catalog = [v for v in load_dataset_catalog() if v["source"] == "dataset"]

    rows = []
    for item in catalog:
        res = run_ppg_pipeline(item["id"], channel=channel, n_fft=n_fft, sqi_thresh=sqi_thresh, ref_bpm=item["bpm_ref"])
        m = res["metrics"]
        rows.append({
            "id": f"{item['index']:02d}",
            "filename": item["filename"],
            "category": item["category"],
            "condition": item["condition"],
            "bpm_ref": item["bpm_ref"],
            "bpm_fft": m["bpm_fft"],
            "bpm_peak": item["bpm_peak_csv"],
            "error": m["error_fft"],
            "pct_error": m["pct_error_fft"],
            "sqi": m["sqi"],
            "status": m["quality_gate"],
        })

    def calc_stats(subset):
        if not subset:
            return {"n": 0, "mae": None, "rmse": None, "medae": None, "r": None, "retention_pct": 0.0}
        refs = np.array([x["bpm_ref"] for x in subset], dtype=float)
        ests = np.array([x["bpm_fft"] for x in subset], dtype=float)
        errs = np.abs(ests - refs)
        r_val = float(np.corrcoef(refs, ests)[0, 1]) if len(subset) >= 2 and np.std(ests) > 0 else None
        return {
            "n": len(subset),
            "mae": round(float(np.mean(errs)), 2),
            "rmse": round(float(np.sqrt(np.mean(errs ** 2))), 2),
            "medae": round(float(np.median(errs)), 2),
            "r": round(r_val, 4) if r_val is not None else None,
            "retention_pct": round(100.0 * len(subset) / len(rows), 1),
        }

    kept = [r for r in rows if r["status"] == "PASS"]
    return jsonify({
        "sqi_thresh": sqi_thresh,
        "all_stats": calc_stats(rows),
        "filtered_stats": calc_stats(kept),
        "rows": rows,
    })


@app.route("/video/<path:video_id>", methods=["GET"])
def stream_video(video_id: str):
    path = resolve_video_path(video_id)
    if path is None:
        return Response("Not found", status=404)

    file_size = path.stat().st_size
    mime = mimetypes.guess_type(str(path))[0] or "video/mp4"
    range_header = request.headers.get("Range")

    if range_header:
        m = re.match(r"bytes=(\d+)-(\d*)", range_header)
        if m:
            start = int(m.group(1))
            end = int(m.group(2)) if m.group(2) else file_size - 1
            end = min(end, file_size - 1)
            length = max(0, end - start + 1)
            with open(path, "rb") as f:
                f.seek(start)
                chunk = f.read(length)
            resp = Response(chunk, 206, mimetype=mime, direct_passthrough=True)
            resp.headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"
            resp.headers["Accept-Ranges"] = "bytes"
            resp.headers["Content-Length"] = str(length)
            return resp

    data = path.read_bytes()
    resp = Response(data, 200, mimetype=mime)
    resp.headers["Accept-Ranges"] = "bytes"
    resp.headers["Content-Length"] = str(file_size)
    return resp


HTML_PAGE = r"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>NovaCare PPG Visualizer — Phân tích Nhịp tim Camera</title>
<style>
  :root {
    --bg: #f1f5f9;
    --card: #ffffff;
    --ink: #0f172a;
    --muted: #64748b;
    --border: #cbd5e1;
    --primary: #0f766e;
    --primary-light: #ccfbf1;
    --red: #dc2626;
    --blue: #2563eb;
    --green: #16a34a;
    --amber: #d97706;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; background: var(--bg); color: var(--ink); }
  header {
    background: linear-gradient(120deg, #0f172a 0%, #0f766e 100%);
    color: #fff; padding: 14px 24px; display: flex; flex-wrap: wrap;
    align-items: center; justify-content: space-between; gap: 12px;
    box-shadow: 0 2px 10px rgba(15,23,42,0.18);
  }
  header h1 { margin: 0; font-size: 19px; font-weight: 700; }
  header p { margin: 2px 0 0; font-size: 12.5px; color: #cbd5e1; }
  .tabs { display: flex; gap: 8px; }
  .tab-btn {
    border: 1px solid rgba(255,255,255,0.28); background: rgba(255,255,255,0.1);
    color: #fff; padding: 8px 14px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 13px;
  }
  .tab-btn.active { background: #fff; color: #0f172a; }
  main { max-width: 1460px; margin: 16px auto; padding: 0 16px 28px; }
  .panel { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; box-shadow: 0 1px 4px rgba(15,23,42,0.05); }
  .controls { display: flex; flex-wrap: wrap; gap: 14px; align-items: end; margin-bottom: 14px; }
  .ctrl-group { display: flex; flex-direction: column; gap: 4px; }
  .ctrl-group label { font-size: 11.5px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .3px; }
  select, input[type="number"], input[type="file"], button {
    font-family: inherit; font-size: 13px; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border); background: #fff;
  }
  button.btn-primary { background: var(--primary); color: #fff; border-color: var(--primary); cursor: pointer; font-weight: 600; }
  button.btn-primary:hover { background: #115e59; }
  button.btn-outline { cursor: pointer; font-weight: 600; color: var(--ink); }
  button.btn-outline:hover { background: #e2e8f0; }

  .grid-main { display: grid; grid-template-columns: 380px 1fr; gap: 14px; align-items: start; }
  @media (max-width: 1080px) { .grid-main { grid-template-columns: 1fr; } }

  .video-wrap { position: relative; background: #000; border-radius: 10px; overflow: hidden; aspect-ratio: 9/16; max-height: 430px; margin: 0 auto; }
  video { width: 100%; height: 100%; object-fit: contain; display: block; }
  .roi-overlay {
    position: absolute; left: 25%; top: 25%; width: 50%; height: 50%;
    border: 2.5px dashed #34d399; box-shadow: 0 0 0 9999px rgba(0,0,0,0.22);
    pointer-events: none; display: flex; align-items: flex-start; justify-content: center;
  }
  .roi-badge {
    background: rgba(15,118,110,0.88); color: #fff; font-size: 11px; font-weight: 700;
    padding: 2px 7px; border-radius: 4px; margin-top: 4px;
  }
  .playback-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
  @media (max-width: 900px) { .kpi-grid { grid-template-columns: repeat(2, 1fr); } }
  .kpi { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
  .kpi .k-lbl { font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; }
  .kpi .k-val { font-size: 21px; font-weight: 800; margin-top: 3px; }
  .kpi .k-sub { font-size: 11.5px; color: var(--muted); margin-top: 2px; }

  .badge-pass { display: inline-block; background: #dcfce7; color: #166534; padding: 2px 9px; border-radius: 999px; font-weight: 700; font-size: 12px; }
  .badge-reject { display: inline-block; background: #fee2e2; color: #991b1b; padding: 2px 9px; border-radius: 999px; font-weight: 700; font-size: 12px; }
  .warn-box { background: #fef3c7; border: 1px solid #f59e0b; color: #92400e; padding: 9px 12px; border-radius: 8px; font-size: 13px; margin-bottom: 12px; display: none; }

  .charts-col { display: grid; grid-template-columns: 1fr; gap: 12px; }
  .chart-card { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
  .chart-hdr { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 13px; font-weight: 700; flex-wrap: wrap; gap: 8px; }
  .chart-legend { display: flex; gap: 12px; font-size: 12px; font-weight: 600; color: var(--muted); align-items: center; }
  canvas { width: 100%; height: 195px; display: block; cursor: crosshair; }

  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: center; }
  th { background: #f8fafc; font-weight: 700; color: #334155; }
  td.left, th.left { text-align: left; }
  tr:hover td { background: #f8fafc; }
  .hidden { display: none !important; }
  .live-readout { margin-top: 10px; padding: 8px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 12.5px; line-height: 1.55; }
</style>
</head>
<body>
<header>
  <div>
    <h1>NovaCare PPG Visualizer — Kiểm tra Nhịp tim qua Camera</h1>
    <p>Pipeline: ROI 50% trung tâm → Tách kênh R/G/B → Butterworth 0.7–3.5 Hz (zero-phase) → Hann + Zero-padded FFT → Spectral SQI</p>
  </div>
  <div class="tabs">
    <button class="tab-btn active" id="tabSingleBtn" onclick="switchTab('single')">1. Phân tích Video Trực quan</button>
    <button class="tab-btn" id="tabBatchBtn" onclick="switchTab('batch')">2. Đối chuẩn 15 Video & Bộ lọc SQI</button>
  </div>
</header>

<main>
  <!-- TAB 1: SINGLE VIDEO VISUALIZER -->
  <section id="tabSingle">
    <div class="panel controls">
      <div class="ctrl-group" style="min-width:290px;flex:1;">
        <label>Chọn video trong bộ dữ liệu</label>
        <select id="videoSelect" onchange="onSelectVideo()"></select>
      </div>
      <div class="ctrl-group">
        <label>Tải lên video mới (.mp4/.mov)</label>
        <div style="display:flex;gap:6px;align-items:center;">
          <input type="file" id="uploadFile" accept="video/*"/>
          <input type="number" id="uploadRef" placeholder="Ref BPM (tuỳ chọn)" style="width:125px;" step="0.1"/>
          <button class="btn-primary" onclick="uploadVideo()">Tải & Phân tích</button>
        </div>
      </div>
      <div class="ctrl-group">
        <label>Kênh màu PPG</label>
        <select id="channelSelect" onchange="reAnalyze()">
          <option value="red" selected>Red (Khuyên dùng - Transillumination)</option>
          <option value="green">Green</option>
          <option value="blue">Blue</option>
        </select>
      </div>
      <div class="ctrl-group">
        <label>Điểm FFT</label>
        <select id="nfftSelect" onchange="reAnalyze()">
          <option value="4096" selected>4096 (0.44 BPM/bin)</option>
          <option value="1024">1024 (1.76 BPM/bin)</option>
        </select>
      </div>
      <div class="ctrl-group" style="min-width:170px;">
        <label>Ngưỡng SQI: <span id="sqiThreshLbl">0.50</span></label>
        <input type="range" id="sqiSlider" min="0.25" max="0.80" step="0.05" value="0.50" oninput="onSqiSlide(this.value)"/>
      </div>
    </div>

    <div id="warnBox" class="warn-box"></div>

    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Nhịp tim FFT (Chính)</div><div class="k-val" id="kpiFft">--</div><div class="k-sub" id="kpiFreq">-- Hz</div></div>
      <div class="kpi"><div class="k-lbl">Nhịp tim Peak (Miền TG)</div><div class="k-val" id="kpiPeak">--</div><div class="k-sub" id="kpiPeakCnt">-- đỉnh tâm thu</div></div>
      <div class="kpi"><div class="k-lbl">Thiết bị chuẩn (Contec)</div><div class="k-val" id="kpiRef">--</div><div class="k-sub" id="kpiErr">Sai số: --</div></div>
      <div class="kpi"><div class="k-lbl">Chỉ số SQI Phổ</div><div class="k-val" id="kpiSqi">--</div><div class="k-sub" id="kpiGate">--</div></div>
      <div class="kpi"><div class="k-lbl">Thông số Video</div><div class="k-val" id="kpiFps">--</div><div class="k-sub" id="kpiDur">--</div></div>
    </div>

    <div class="grid-main">
      <!-- Left Column: Video + ROI + Sync readout -->
      <div class="panel">
        <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">Bước 1: Quan sát Video & Vùng lấy mẫu ROI (50% tâm)</div>
        <div class="video-wrap">
          <video id="vidPlayer" controls playsinline></video>
          <div class="roi-overlay" id="roiBox"><span class="roi-badge">ROI 50% Trung tâm</span></div>
        </div>
        <div class="playback-bar">
          <div style="display:flex;gap:6px;">
            <button class="btn-outline" onclick="togglePlay()">Phát / Tạm dừng</button>
            <button class="btn-outline" onclick="setSpeed(0.5)">0.5×</button>
            <button class="btn-outline" onclick="setSpeed(1.0)">1×</button>
            <button class="btn-outline" onclick="setSpeed(2.0)">2×</button>
          </div>
          <label style="font-size:12px;display:flex;align-items:center;gap:4px;">
            <input type="checkbox" checked onchange="document.getElementById('roiBox').style.display=this.checked?'flex':'none'"/> Hiện khung ROI
          </label>
        </div>
        <div class="live-readout" id="liveReadout">
          Thời điểm: <b>0.00 s</b> | Biên độ lọc: <b>--</b><br/>
          Trung bình ROI: R=<b id="meanR">--</b> · G=<b id="meanG">--</b> · B=<b id="meanB">--</b><br/>
          <span style="color:var(--muted);">Mẹo: Click vào bất kỳ đồ thị thời gian nào bên phải để tua video tới đúng giây đó.</span>
        </div>
      </div>

      <!-- Right Column: 4 Step-by-Step Interactive Plots -->
      <div class="charts-col">
        <div class="chart-card">
          <div class="chart-hdr">
            <span>Bước 2: Tín hiệu Quang học Thô trong vùng ROI theo thời gian</span>
            <div class="chart-legend">
              <label><input type="checkbox" id="chkR" checked onchange="drawAllPlots()"/> <span style="color:#dc2626">Red</span></label>
              <label><input type="checkbox" id="chkG" onchange="drawAllPlots()"/> <span style="color:#16a34a">Green</span></label>
              <label><input type="checkbox" id="chkB" onchange="drawAllPlots()"/> <span style="color:#2563eb">Blue</span></label>
            </div>
          </div>
          <canvas id="cvRaw" width="980" height="190"></canvas>
        </div>

        <div class="chart-card">
          <div class="chart-hdr">
            <span>Bước 3: Dạng sóng sau lọc Butterworth (0.7–3.5 Hz, Zero-Phase) & Đỉnh tâm thu</span>
            <div class="chart-legend">
              <span style="color:#0284c7">━ Sóng PPG lọc</span>
              <span style="color:#dc2626">● Đỉnh tâm thu</span>
              <span style="color:#64748b">┆ Bỏ qua 1.5s đầu</span>
            </div>
          </div>
          <canvas id="cvFilt" width="980" height="190"></canvas>
        </div>

        <div class="chart-card">
          <div class="chart-hdr">
            <span>Bước 4: Phổ công suất FFT & Cửa sổ Chất lượng SQI (f_peak ± 0.15 Hz)</span>
            <div class="chart-legend">
              <span style="color:#0f766e">█ Vùng năng lượng SQI</span>
              <span style="color:#dc2626">┆ Đỉnh FFT</span>
              <span style="color:#16a34a">┆ Thiết bị chuẩn</span>
            </div>
          </div>
          <canvas id="cvFft" width="980" height="195"></canvas>
        </div>

        <div class="chart-card">
          <div class="chart-hdr">
            <span>Bước 5: Diễn biến Nhịp tim & SQI theo cửa sổ trượt (8 giây)</span>
            <div class="chart-legend">
              <span style="color:#7c3aed">━ BPM cửa sổ 8s</span>
              <span style="color:#d97706">━ SQI (0–1)</span>
            </div>
          </div>
          <canvas id="cvSlide" width="980" height="185"></canvas>
        </div>
      </div>
    </div>
  </section>

  <!-- TAB 2: BATCH 15-VIDEO EVALUATOR -->
  <section id="tabBatch" class="hidden">
    <div class="panel" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
      <div>
        <h3 style="margin:0 0 4px;">Đánh giá Hồi cứu Bộ lọc SQI trên 15 Video Thực nghiệm</h3>
        <div style="font-size:13px;color:var(--muted);">Kéo thanh trượt để quan sát tác động của ngưỡng SQI đến sai số MAE và tỷ lệ giữ lại bản ghi.</div>
      </div>
      <div style="display:flex;align-items:center;gap:12px;">
        <label style="font-weight:700;font-size:13.5px;">Ngưỡng SQI: <span id="batchSqiLbl">0.50</span></label>
        <input type="range" id="batchSqiSlider" min="0.00" max="0.80" step="0.05" value="0.50" oninput="loadBatch(this.value)"/>
      </div>
    </div>

    <div class="kpi-grid" style="grid-template-columns: repeat(4, 1fr);">
      <div class="kpi"><div class="k-lbl">Trước lọc SQI (15/15)</div><div class="k-val" id="bAllMae">--</div><div class="k-sub" id="bAllSub">--</div></div>
      <div class="kpi"><div class="k-lbl">Sau lọc SQI</div><div class="k-val" id="bFiltMae" style="color:var(--primary)">--</div><div class="k-sub" id="bFiltSub">--</div></div>
      <div class="kpi"><div class="k-lbl">Tỷ lệ giữ lại</div><div class="k-val" id="bRetain">--</div><div class="k-sub" id="bRetainCnt">--</div></div>
      <div class="kpi"><div class="k-lbl">Tương quan Pearson r</div><div class="k-val" id="bFiltR">--</div><div class="k-sub" id="bAllR">--</div></div>
    </div>

    <div class="panel" style="overflow-x:auto;">
      <table>
        <thead>
          <tr>
            <th>ID</th><th class="left">Tệp & Kịch bản</th><th>Nhóm</th>
            <th>Ref (BPM)</th><th>FFT (BPM)</th><th>Peak (BPM)</th>
            <th>Sai số FFT</th><th>% Lỗi</th><th>SQI</th><th>Quality Gate</th><th>Thao tác</th>
          </tr>
        </thead>
        <tbody id="batchBody"></tbody>
      </table>
    </div>
  </section>
</main>

<script>
let DATA = null;
let CURRENT_ID = null;
let RAF_ID = null;
let BATCH_LOADED = false;

async function init() {
  const res = await fetch('/api/videos');
  const json = await res.json();
  const sel = document.getElementById('videoSelect');
  sel.innerHTML = '';
  for (const v of json.videos) {
    const opt = document.createElement('option');
    opt.value = v.id;
    const refTxt = v.bpm_ref != null ? ` | Ref=${v.bpm_ref}` : '';
    opt.textContent = `${String(v.index).padStart(2,'0')}. ${v.filename} — ${v.condition}${refTxt}`;
    sel.appendChild(opt);
  }
  if (json.videos.length > 0) {
    CURRENT_ID = json.videos[0].id;
    await loadVideoAndAnalyze(CURRENT_ID);
  }
}

function switchTab(tab) {
  document.getElementById('tabSingle').classList.toggle('hidden', tab !== 'single');
  document.getElementById('tabBatch').classList.toggle('hidden', tab !== 'batch');
  document.getElementById('tabSingleBtn').classList.toggle('active', tab === 'single');
  document.getElementById('tabBatchBtn').classList.toggle('active', tab === 'batch');
  if (tab === 'batch' && !BATCH_LOADED) {
    BATCH_LOADED = true;
    loadBatch(document.getElementById('batchSqiSlider').value);
  }
}

async function onSelectVideo() {
  CURRENT_ID = document.getElementById('videoSelect').value;
  await loadVideoAndAnalyze(CURRENT_ID);
}

async function reAnalyze() {
  if (!CURRENT_ID) return;
  await fetchAnalysisOnly(CURRENT_ID);
}

async function loadVideoAndAnalyze(videoId) {
  const vid = document.getElementById('vidPlayer');
  vid.src = '/video/' + encodeURIComponent(videoId);
  vid.load();
  await fetchAnalysisOnly(videoId);
}

async function fetchAnalysisOnly(videoId) {
  const ch = document.getElementById('channelSelect').value;
  const nfft = document.getElementById('nfftSelect').value;
  const sqiT = document.getElementById('sqiSlider').value;
  const res = await fetch(`/api/analyze/${encodeURIComponent(videoId)}?channel=${ch}&nfft=${nfft}&sqi_thresh=${sqiT}`);
  const d = await res.json();
  if (d.error) { alert(d.error); return; }
  DATA = d;
  updateUI();
  drawAllPlots();
}

async function uploadVideo() {
  const fi = document.getElementById('uploadFile');
  if (!fi.files || !fi.files[0]) { alert('Vui lòng chọn tệp video trước.'); return; }
  const fd = new FormData();
  fd.append('video', fi.files[0]);
  const ref = document.getElementById('uploadRef').value;
  if (ref) fd.append('bpm_ref', ref);

  const res = await fetch('/api/upload', { method: 'POST', body: fd });
  const j = await res.json();
  if (j.error) { alert('Lỗi tải video: ' + j.error); return; }
  await init();
  document.getElementById('videoSelect').value = j.video_id;
  CURRENT_ID = j.video_id;
  await loadVideoAndAnalyze(j.video_id);
}

function onSqiSlide(val) {
  document.getElementById('sqiThreshLbl').textContent = Number(val).toFixed(2);
  if (!DATA) return;
  DATA.sqi_thresh = Number(val);
  DATA.metrics.quality_gate = (!DATA.flat_signal && DATA.metrics.sqi >= Number(val)) ? 'PASS' : 'REJECT';
  updateGateUI();
}

function updateGateUI() {
  const m = DATA.metrics;
  const pass = m.quality_gate === 'PASS';
  document.getElementById('kpiGate').innerHTML = pass
    ? `<span class="badge-pass">PASS (≥ ${Number(DATA.sqi_thresh).toFixed(2)})</span>`
    : `<span class="badge-reject">REJECT (< ${Number(DATA.sqi_thresh).toFixed(2)})</span>`;
}

function updateUI() {
  const m = DATA.metrics;
  const warn = document.getElementById('warnBox');
  if (DATA.warning) { warn.textContent = DATA.warning; warn.style.display = 'block'; }
  else { warn.style.display = 'none'; }

  document.getElementById('kpiFft').textContent = m.bpm_fft > 0 ? `${m.bpm_fft.toFixed(1)} BPM` : '--';
  document.getElementById('kpiFreq').textContent = `f_peak = ${m.f_peak_hz.toFixed(3)} Hz`;
  document.getElementById('kpiPeak').textContent = m.bpm_peak > 0 ? `${m.bpm_peak.toFixed(1)} BPM` : '--';
  document.getElementById('kpiPeakCnt').textContent = `${m.systolic_peak_count} đỉnh tâm thu`;
  document.getElementById('kpiRef').textContent = m.bpm_ref != null ? `${m.bpm_ref.toFixed(1)} BPM` : 'Không có';
  document.getElementById('kpiErr').textContent = m.error_fft != null ? `Sai số: ${m.error_fft.toFixed(2)} BPM (${m.pct_error_fft.toFixed(1)}%)` : 'Chưa đối chuẩn';
  document.getElementById('kpiSqi').textContent = m.sqi.toFixed(3);
  updateGateUI();
  document.getElementById('kpiFps').textContent = `${DATA.fps} FPS`;
  document.getElementById('kpiDur').textContent = `${DATA.duration}s · ${DATA.n_frames} khung · ${DATA.resolution}`;
  document.getElementById('meanR').textContent = DATA.channel_means.red;
  document.getElementById('meanG').textContent = DATA.channel_means.green;
  document.getElementById('meanB').textContent = DATA.channel_means.blue;
}

function togglePlay() {
  const v = document.getElementById('vidPlayer');
  if (v.paused) v.play(); else v.pause();
}
function setSpeed(sp) { document.getElementById('vidPlayer').playbackRate = sp; }

function getCursorTime() { return document.getElementById('vidPlayer').currentTime || 0; }

function drawLineChart(canvasId, xs, seriesList, opts) {
  const cv = document.getElementById(canvasId);
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const pad = { l: 52, r: 16, t: 14, b: 26 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;

  if (!xs || xs.length < 2) {
    ctx.fillStyle = '#64748b'; ctx.font = '13px Segoe UI';
    ctx.fillText('Không có dữ liệu hợp lệ để hiển thị.', pad.l, pad.t + 30);
    return;
  }
  const xmin = xs[0], xmax = xs[xs.length - 1];
  let ymin = opts.ymin, ymax = opts.ymax;
  if (ymin == null || ymax == null) {
    let lo = Infinity, hi = -Infinity;
    for (const s of seriesList) {
      for (const v of s.ys) { if (v < lo) lo = v; if (v > hi) hi = v; }
    }
    if (!isFinite(lo) || lo === hi) { lo = (lo || 0) - 1; hi = (hi || 0) + 1; }
    const m = (hi - lo) * 0.12;
    ymin = lo - m; ymax = hi + m;
  }

  const X = x => pad.l + ((x - xmin) / Math.max(1e-9, xmax - xmin)) * pw;
  const Y = y => pad.t + ph - ((y - ymin) / Math.max(1e-9, ymax - ymin)) * ph;

  // Grid & axes
  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
  ctx.font = '11px Segoe UI'; ctx.fillStyle = '#475569';
  for (let i = 0; i <= 4; i++) {
    const yv = ymin + (ymax - ymin) * i / 4;
    const yp = Y(yv);
    ctx.beginPath(); ctx.moveTo(pad.l, yp); ctx.lineTo(pad.l + pw, yp); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(yv.toFixed(opts.yDec ?? 1), pad.l - 6, yp + 4);
  }
  for (let i = 0; i <= 6; i++) {
    const xv = xmin + (xmax - xmin) * i / 6;
    const xp = X(xv);
    ctx.beginPath(); ctx.moveTo(xp, pad.t); ctx.lineTo(xp, pad.t + ph); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillText(xv.toFixed(1) + (opts.xUnit || 's'), xp, H - 6);
  }

  // Optional shaded region
  if (opts.shade) {
    const sx1 = Math.max(pad.l, X(opts.shade[0])), sx2 = Math.min(pad.l + pw, X(opts.shade[1]));
    if (sx2 > sx1) {
      ctx.fillStyle = 'rgba(15, 118, 110, 0.16)';
      ctx.fillRect(sx1, pad.t, sx2 - sx1, ph);
    }
  }

  // Trim line
  if (opts.trimX != null) {
    const tx = X(opts.trimX);
    ctx.save(); ctx.strokeStyle = '#64748b'; ctx.setLineDash([4,4]);
    ctx.beginPath(); ctx.moveTo(tx, pad.t); ctx.lineTo(tx, pad.t + ph); ctx.stroke();
    ctx.restore();
  }

  // Curves
  for (const s of seriesList) {
    ctx.strokeStyle = s.color; ctx.lineWidth = s.lw || 1.8;
    ctx.beginPath();
    for (let i = 0; i < xs.length; i++) {
      const xp = X(xs[i]), yp = Y(s.ys[i]);
      if (i === 0) ctx.moveTo(xp, yp); else ctx.lineTo(xp, yp);
    }
    ctx.stroke();
  }

  // Peaks scatter
  if (opts.dots) {
    ctx.fillStyle = '#dc2626';
    for (let i = 0; i < opts.dots.xs.length; i++) {
      ctx.beginPath();
      ctx.arc(X(opts.dots.xs[i]), Y(opts.dots.ys[i]), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Vertical markers (e.g. FFT peak, Ref BPM)
  if (opts.vlines) {
    for (const vl of opts.vlines) {
      if (vl.x == null || vl.x < xmin || vl.x > xmax) continue;
      const xp = X(vl.x);
      ctx.save(); ctx.strokeStyle = vl.color; ctx.lineWidth = 1.8; ctx.setLineDash(vl.dash || [5,4]);
      ctx.beginPath(); ctx.moveTo(xp, pad.t); ctx.lineTo(xp, pad.t + ph); ctx.stroke();
      ctx.fillStyle = vl.color; ctx.font = 'bold 11.5px Segoe UI'; ctx.textAlign = 'left';
      ctx.fillText(vl.label, Math.min(xp + 5, pad.l + pw - 95), pad.t + (vl.yOff || 14));
      ctx.restore();
    }
  }

  // Synchronized time cursor
  if (opts.cursorT != null && opts.cursorT >= xmin && opts.cursorT <= xmax) {
    const cx = X(opts.cursorT);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(cx, pad.t); ctx.lineTo(cx, pad.t + ph); ctx.stroke();
  }
}

function drawAllPlots() {
  if (!DATA) return;
  const s = DATA.series;
  const curT = getCursorTime();

  // Plot 1: Raw RGB
  const rawSeries = [];
  if (document.getElementById('chkR').checked) rawSeries.push({ ys: s.red, color: '#dc2626', lw: 1.7 });
  if (document.getElementById('chkG').checked) rawSeries.push({ ys: s.green, color: '#16a34a', lw: 1.7 });
  if (document.getElementById('chkB').checked) rawSeries.push({ ys: s.blue, color: '#2563eb', lw: 1.7 });
  if (rawSeries.length === 0) rawSeries.push({ ys: s[DATA.channel], color: '#dc2626', lw: 1.7 });
  drawLineChart('cvRaw', s.t, rawSeries, { yDec: 1, cursorT: curT });

  // Plot 2: Filtered + systolic peaks
  drawLineChart('cvFilt', s.t, [{ ys: s.filtered, color: '#0284c7', lw: 1.6 }], {
    yDec: 2, trimX: s.trim_time, cursorT: curT,
    dots: { xs: s.peaks_t, ys: s.peaks_v }
  });

  // Plot 3: FFT Spectrum + SQI window (+-0.15 Hz = +-9 BPM)
  const pkBpm = DATA.metrics.bpm_fft;
  const refBpm = DATA.metrics.bpm_ref;
  drawLineChart('cvFft', s.fft_bpm, [{ ys: s.fft_mag, color: '#0f766e', lw: 2.0 }], {
    ymin: 0, ymax: 1.08, yDec: 2, xUnit: ' BPM',
    shade: pkBpm > 0 ? [pkBpm - 9, pkBpm + 9] : null,
    vlines: [
      { x: pkBpm, color: '#dc2626', dash: [5,4], label: `FFT: ${pkBpm.toFixed(1)}`, yOff: 15 },
      { x: refBpm, color: '#16a34a', dash: [2,3], label: refBpm ? `Ref: ${refBpm.toFixed(1)}` : '', yOff: 31 }
    ]
  });

  // Plot 4: Sliding BPM (and scaled SQI text in readout)
  if (s.sliding_t.length >= 2) {
    drawLineChart('cvSlide', s.sliding_t, [
      { ys: s.sliding_bpm, color: '#7c3aed', lw: 2.0 },
      { ys: s.sliding_sqi.map(v => v * 100), color: '#d97706', lw: 1.6 }
    ], { yDec: 0, cursorT: curT });
  } else {
    drawLineChart('cvSlide', [], [], {});
  }

  // Update live frame text readout
  const idx = Math.min(s.t.length - 1, Math.max(0, Math.round(curT * DATA.fps)));
  const fval = s.filtered[idx] != null ? s.filtered[idx].toFixed(3) : '--';
  const rval = s[DATA.channel][idx] != null ? s[DATA.channel][idx].toFixed(2) : '--';
  document.getElementById('liveReadout').innerHTML =
    `Thời điểm: <b>${curT.toFixed(2)} s</b> | Tín hiệu thô (${DATA.channel}): <b>${rval}</b> | Sau lọc: <b>${fval}</b><br/>` +
    `Trung bình ROI: R=<b id="meanR">${DATA.channel_means.red}</b> · G=<b id="meanG">${DATA.channel_means.green}</b> · B=<b id="meanB">${DATA.channel_means.blue}</b><br/>` +
    `<span style="color:var(--muted);">Cam/Tím trên Bước 5: Tím = BPM (cửa sổ 8s), Cam = SQI × 100. Click đồ thị để tua video.</span>`;
}

// Click on time plots to seek video
for (const id of ['cvRaw', 'cvFilt', 'cvSlide']) {
  document.getElementById(id).addEventListener('click', (ev) => {
    if (!DATA || !DATA.duration) return;
    const rect = ev.target.getBoundingClientRect();
    const xPx = (ev.clientX - rect.left) * (ev.target.width / rect.width);
    const padL = 52, padR = 16;
    const frac = Math.min(1, Math.max(0, (xPx - padL) / (ev.target.width - padL - padR)));
    document.getElementById('vidPlayer').currentTime = frac * DATA.duration;
    drawAllPlots();
  });
}

// Smooth animation loop while video plays
const vidEl = document.getElementById('vidPlayer');
function animLoop() {
  drawAllPlots();
  if (!vidEl.paused && !vidEl.ended) RAF_ID = requestAnimationFrame(animLoop);
}
vidEl.addEventListener('play', () => { cancelAnimationFrame(RAF_ID); animLoop(); });
vidEl.addEventListener('seeked', () => drawAllPlots());
vidEl.addEventListener('timeupdate', () => { if (vidEl.paused) drawAllPlots(); });

async function loadBatch(val) {
  document.getElementById('batchSqiLbl').textContent = Number(val).toFixed(2);
  const res = await fetch(`/api/batch?sqi_thresh=${val}`);
  const d = await res.json();
  document.getElementById('bAllMae').textContent = `${d.all_stats.mae} BPM`;
  document.getElementById('bAllSub').textContent = `RMSE ${d.all_stats.rmse} · MedAE ${d.all_stats.medae}`;
  document.getElementById('bFiltMae').textContent = d.filtered_stats.mae != null ? `${d.filtered_stats.mae} BPM` : '--';
  document.getElementById('bFiltSub').textContent = d.filtered_stats.rmse != null ? `RMSE ${d.filtered_stats.rmse} · MedAE ${d.filtered_stats.medae}` : 'Không còn mẫu';
  document.getElementById('bRetain').textContent = `${d.filtered_stats.retention_pct}%`;
  document.getElementById('bRetainCnt').textContent = `${d.filtered_stats.n} / ${d.all_stats.n} video đạt chuẩn`;
  document.getElementById('bFiltR').textContent = d.filtered_stats.r != null ? d.filtered_stats.r.toFixed(4) : '--';
  document.getElementById('bAllR').textContent = `Trước lọc: r = ${d.all_stats.r}`;

  const tb = document.getElementById('batchBody');
  tb.innerHTML = '';
  for (const r of d.rows) {
    const tr = document.createElement('tr');
    const badge = r.status === 'PASS' ? '<span class="badge-pass">PASS</span>' : '<span class="badge-reject">REJECT</span>';
    tr.innerHTML = `
      <td><b>${r.id}</b></td>
      <td class="left"><b>${r.filename}</b><br/><span style="font-size:11.5px;color:#64748b">${r.condition}</span></td>
      <td>${r.category}</td>
      <td>${r.bpm_ref.toFixed(1)}</td>
      <td><b>${r.bpm_fft.toFixed(1)}</b></td>
      <td>${r.bpm_peak.toFixed(1)}</td>
      <td>${r.error.toFixed(2)}</td>
      <td>${r.pct_error.toFixed(1)}%</td>
      <td><b>${r.sqi.toFixed(3)}</b></td>
      <td>${badge}</td>
      <td><button class="btn-outline" onclick="openFromBatch('${r.filename}')">Xem chi tiết</button></td>
    `;
    tb.appendChild(tr);
  }
}

async function openFromBatch(fname) {
  switchTab('single');
  document.getElementById('videoSelect').value = fname;
  CURRENT_ID = fname;
  await loadVideoAndAnalyze(fname);
}

init();
</script>
</body>
</html>
"""


@app.route("/", methods=["GET"])
def index():
    return Response(HTML_PAGE, mimetype="text/html; charset=utf-8")


def _pick_available_port(preferred: int, host: str) -> int:
    """Return the first bindable port in [preferred, preferred + 9]."""
    for candidate in range(preferred, preferred + 10):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((host, candidate))
                return candidate
            except OSError:
                continue
    return preferred


def _open_browser_when_ready(host: str, port: int) -> None:
    """Poll until the HTTP server accepts TCP connections, then open the browser."""
    deadline = time.monotonic() + 15.0
    while time.monotonic() < deadline:
        try:
            with socket.create_connection((host, port), timeout=0.3):
                webbrowser.open(f"http://{host}:{port}")
                return
        except OSError:
            time.sleep(0.2)


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    preferred_port = int(os.environ.get("PORT", "5050"))
    bind_host = "0.0.0.0" if host in {"0.0.0.0", "::"} else host
    port = _pick_available_port(preferred_port, bind_host)
    if os.environ.get("OPEN_BROWSER", "0") == "1":
        threading.Thread(
            target=_open_browser_when_ready,
            args=("127.0.0.1" if bind_host == "0.0.0.0" else bind_host, port),
            daemon=True,
        ).start()
    display_host = "127.0.0.1" if bind_host == "0.0.0.0" else bind_host
    print(f"NovaCare PPG Visualizer running at http://{display_host}:{port}", flush=True)
    app.run(host=bind_host, port=port, debug=False, threaded=True, use_reloader=False)
