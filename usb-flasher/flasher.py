#!/usr/bin/env python3
"""
USB-флашер для USI IoT Platform.

Запускается на компьютере пользователя, к которому устройство подключено по USB
(Serial/COM-порт). Браузер не имеет прямого доступа к COM-порту, поэтому прошивка
по USB организована через этого агента:

  1. Веб-интерфейс создаёт задачу на прошивку (POST /api/devices/{id}/firmware/usb/flash),
     которая сохраняется в файл-очередь на сервере.
  2. Агент опрашивает GET /api/usb-flash/pending, скачивает бинарник прошивки с сервера.
  3. Агент прошивает устройство esptool.py через последовательный порт.
  4. Агент отсылает результат POST /api/usb-flash/{job_id}/result.

Альтернатива без агента — Web Serial API (Chrome/Edge) прямо из браузера.
"""

import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import requests

API_BASE = os.getenv("API_BASE_URL", "http://localhost:8000/api").rstrip("/")
PORT = os.getenv("USB_FLASHER_PORT", "/dev/ttyUSB0")
BAUD = int(os.getenv("USB_FLASHER_BAUD", "115200"))
POLL_INTERVAL = float(os.getenv("USB_FLASHER_POLL_INTERVAL", "5"))
WORK_DIR = Path(os.getenv("USB_FLASHER_WORK_DIR", "./usb_flash_work"))
WORK_DIR.mkdir(parents=True, exist_ok=True)

# Адресная зона прошивки Arduino-ESP32 (сам скомпилированный .bin приложения).
# Загрузчик и таблица разделов прописываются один раз при первой прошивке через Arduino IDE.
FLASH_ADDRESS = "0x10000"


def _esptool_cmd():
    """Вернуть команду вызова esptool (скрипт или python -m esptool)."""
    if shutil.which("esptool.py"):
        return ["esptool.py"]
    return [sys.executable, "-m", "esptool"]


def download_firmware(url: str, dest: Path) -> None:
    """Скачать бинарник прошивки с сервера."""
    print(f"[flasher] скачивание прошивки: {url}")
    with urllib.request.urlopen(url) as response, open(dest, "wb") as out:
        shutil.copyfileobj(response, out)
    print(f"[flasher] сохранено в {dest} ({dest.stat().st_size} байт)")


def flash_job(job: dict) -> None:
    """Прошить одно устройство согласно задаче job."""
    firmware_url = job["firmware_url"]
    dest = WORK_DIR / f"firmware_{job['id']}.bin"
    download_firmware(firmware_url, dest)

    cmd = _esptool_cmd() + [
        "--port", PORT,
        "--baud", str(BAUD),
        "--before", "default_reset",
        "--after", "hard_reset",
        "write_flash", FLASH_ADDRESS, str(dest),
    ]
    print(f"[flasher] прошивка устройства {job['device_id']} на {PORT}: {' '.join(cmd)}")
    subprocess.run(cmd, check=True)
    print(f"[flasher] устройство {job['device_id']} успешно прошито")


def main() -> None:
    print(f"[flasher] USB-флашер USI запущен")
    print(f"[flasher] API={API_BASE}  PORT={PORT}  BAUD={BAUD}  интервал={POLL_INTERVAL}s")

    while True:
        try:
            resp = requests.get(f"{API_BASE}/usb-flash/pending", timeout=15)
            jobs = resp.json() if resp.status_code == 200 else []
        except Exception as exc:
            print(f"[flasher] опрос API не удался: {exc}")
            jobs = []

        for job in jobs:
            try:
                flash_job(job)
                requests.post(
                    f"{API_BASE}/usb-flash/{job['id']}/result",
                    json={"status": "success", "message": "flashed successfully"},
                    timeout=15,
                )
            except Exception as exc:
                print(f"[flasher] задача {job['id']} завершилась с ошибкой: {exc}")
                try:
                    requests.post(
                        f"{API_BASE}/usb-flash/{job['id']}/result",
                        json={"status": "failed", "message": str(exc)},
                        timeout=15,
                    )
                except Exception:
                    pass

        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    main()
