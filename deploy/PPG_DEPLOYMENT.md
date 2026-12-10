# PPG Visualizer production deployment

\`ppg-visualizer\` is defined in \`docker-compose.prod.yml\` and listens on \`127.0.0.1:5050\` on the VPS. Uploaded videos are persisted in \`SSRC/ppg_dataset/uploads\`.

## DNS

Create an \`A\` record named \`ppg\` pointing to the VPS IP. Use \`ppg.novacare-health.me\` as the public hostname.

## Start the service

\`\`\`bash
cd /opt/novacare
docker compose -f docker-compose.prod.yml up -d --build ppg-visualizer
docker compose -f docker-compose.prod.yml ps ppg-visualizer
curl -fsS http://127.0.0.1:5050/
\`\`\`

## Nginx and HTTPS

\`\`\`bash
sudo cp /opt/novacare/deploy/nginx/ppg.novacare-health.conf /etc/nginx/sites-available/ppg.novacare-health.conf
sudo ln -sf /etc/nginx/sites-available/ppg.novacare-health.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d ppg.novacare-health.me
\`\`\`

The proxy accepts uploads up to 250 MB and allows up to five minutes for video analysis. Do not package the complete dataset into the production image; upload only clips required for testing. Stop the service after a demo if VPS resources are limited:

\`\`\`bash
docker compose -f docker-compose.prod.yml stop ppg-visualizer
\`\`\`
