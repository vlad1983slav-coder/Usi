FROM python:3.11-slim

RUN pip install --no-cache-dir requests esptool pyserial

WORKDIR /app
COPY flasher.py .

# Порт и скорость COM-порта по умолчанию; переопределяются через переменные окружения
ENV USB_FLASHER_PORT=/dev/ttyUSB0
ENV USB_FLASHER_BAUD=115200
ENV USB_FLASHER_POLL_INTERVAL=5
ENV API_BASE_URL=http://backend:8000/api

CMD ["python", "flasher.py"]
