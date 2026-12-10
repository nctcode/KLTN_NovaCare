FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir \
    flask \
    numpy \
    scipy \
    opencv-python-headless \
    werkzeug

COPY ppg_visualizer_app.py ./
COPY ket_qua_thuc_nghiem_thuc_te.csv* ./

RUN mkdir -p /app/uploads

ENV HOST=0.0.0.0
ENV PORT=5050
ENV OPEN_BROWSER=0

EXPOSE 5050

CMD ["python", "ppg_visualizer_app.py"]
