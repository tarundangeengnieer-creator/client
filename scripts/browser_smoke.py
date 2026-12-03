"""Exercise the real workstation and API with temporary local data."""

from contextlib import ExitStack, contextmanager
import json
import os
from pathlib import Path
from secrets import token_urlsafe
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

WEB = Path(__file__).resolve().parents[1]
API = WEB.parent / "backend"


def available_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


@contextmanager
def service(cmd, cwd, env, log):
    with log.open("w", encoding="utf-8") as output:
        process = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=output, stderr=subprocess.STDOUT)
    try:
        yield process
    except Exception:
        print("\n".join(log.read_text(encoding="utf-8", errors="replace").splitlines()[-18:]))
        raise
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def wait_for(url, process):
    deadline = time.monotonic() + 45
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"Service exited before {url} became ready")
        try:
            with opener.open(url, timeout=2):
                return
        except OSError:
            time.sleep(0.2)
    raise RuntimeError(f"Timed out waiting for {url}")


def main():
    default_python = API / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    python = Path(os.environ.get("ASHIELDER_BACKEND_PYTHON", default_python))
    vite = WEB / "node_modules/vite/bin/vite.js"
    node = shutil.which("node")
    if not (python.is_file() and vite.is_file() and node):
        raise RuntimeError("Install the backend and workstation dependencies before running the browser check")

    api_port = available_port()
    web_port = available_port()
    api_url = f"http://127.0.0.1:{api_port}"
    web_url = f"http://127.0.0.1:{web_port}"
    with tempfile.TemporaryDirectory(prefix="ashielder-browser-", ignore_cleanup_errors=True) as temp, ExitStack() as stack:
        directory = Path(temp)
        env = os.environ | {
            "APP_ENV": "development", "DEMO_MODE": "false",
            "DATABASE_URL": "sqlite:///" + (directory / "smoke.sqlite3").as_posix(),
            "AUTH_ACCOUNTS_FILE": str(directory / "accounts.json"),
            "JWT_SECRET_KEY": token_urlsafe(48), "SECRET_KEY": "",
            "CORS_ALLOWED_ORIGINS": web_url,
            "VIRUSTOTAL_API_KEY": "", "ABUSEIPDB_API_KEY": "", "IPINFO_TOKEN": "",
            "SUPABASE_URL": "", "SUPABASE_SERVICE_KEY": "", "GROQ_API_KEY": "",
            "GMAIL_ENABLED": "false", "GMAIL_CLIENT_ID": "", "GEOLOCATION_EXTERNAL_ENABLED": "false",
            "VITE_API_BASE_URL": api_url, "VITE_DEMO_MODE": "false", "VITE_GMAIL_PILOT": "false",
        }
        api = stack.enter_context(service(
            [str(python), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(api_port)],
            API, env, directory / "api.log",
        ))
        wait_for(api_url + "/readyz", api)
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(api_url + "/readyz", timeout=2) as response:
            m2_ready = json.load(response)["models"]["M2IntentClassifier"]
        web = stack.enter_context(service(
            [node, str(vite), "--host", "127.0.0.1", "--port", str(web_port), "--strictPort"],
            WEB, env, directory / "vite.log",
        ))
        wait_for(web_url + "/login", web)
        print("API readiness and workstation startup verified")

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel="msedge" if os.name == "nt" else None)
            context = browser.new_context(viewport={"width": 390, "height": 844})
            context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(web_url + "/") else route.abort())
            page = context.new_page()
            page.set_default_timeout(30000)
            page.goto(web_url + "/")
            expect(page.get_by_role("heading", level=1, name="Every Threat Leaves a Trace.")).to_be_visible()
            expect(page.get_by_role("heading", name="Explore a Sample Investigation")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.get_by_role("button", name="Analyze Email — Launch Email Threat Analysis").click()
            expect(page).to_have_url(web_url + "/login")
            print("Upstream landing page, sample cases, and sign-in gate verified at mobile viewport")
            page.get_by_role("button", name="Create account", exact=True).click()
            page.get_by_label("Email address").fill("browser-analyst@example.com")
            page.get_by_label("Password", exact=True).fill(token_urlsafe(18))
            page.get_by_role("button", name="Create account", exact=True).click()
            expect(page.get_by_role("heading", name="Security overview")).to_be_visible()
            expect(page.get_by_text("No investigations found.")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            print("Account signup and sign-in verified at mobile viewport")

            page.locator("#header-analyze-email-btn").click()
            dialog = page.get_by_role("dialog", name="Analyze Message")
            expect(dialog).to_be_visible()
            dialog.get_by_label("Email file").set_input_files(API / "demo/demo_routine.eml")
            with page.expect_response(lambda response: response.url.endswith("/investigations/analyze"), timeout=30000) as received:
                started = time.perf_counter()
                dialog.get_by_role("button", name="Scan email", exact=True).click()
            response = received.value
            assert response.status == 200, response.text()
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            result = response.json()
            expect(dialog.get_by_text("Email scan result")).to_be_visible()
            dialog.get_by_role("button", name="View case").click()
            expect(page).to_have_url(web_url + "/case/" + result["investigation_id"])
            expect(page.get_by_role("heading", level=1, name="Project rehearsal at 3 pm")).to_be_visible()
            expect(page.get_by_role("button", name="Download PDF report")).to_be_visible()
            print(f"Routine email scan, saved case, and report verified in {elapsed_ms} ms")

            page.set_viewport_size({"width": 1280, "height": 800})
            page.locator("#header-analyze-email-btn").click()
            expect(dialog).to_be_visible()
            dialog.get_by_role("button", name="Message", exact=True).click()
            dialog.get_by_label("Message text").fill("The project meeting starts at 10 tomorrow. Bring your notes.")
            with page.expect_response(lambda response: response.url.endswith("/messages/scan")) as received:
                dialog.get_by_role("button", name="Scan message", exact=True).click()
            assert received.value.status == 200, received.value.text()
            expected_verdict = "low_signal" if m2_ready else "inconclusive"
            assert received.value.json()["verdict"] == expected_verdict, received.value.text()
            print("Manual SMS scan verified at desktop viewport")
            browser.close()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()
