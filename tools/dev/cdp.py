#!/usr/bin/env python3
# Steuert ein Headless-Chrome per DevTools-Protokoll: python cdp.py plan.json
import json, sys, time, subprocess, base64, urllib.request, os, signal
import websocket

PORT = 9333
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
W, H = 1400, 860

def main():
    plan = json.load(open(sys.argv[1]))
    proc = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={PORT}", "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist",
                             "--user-data-dir=" + os.path.join(os.path.dirname(os.path.abspath(__file__)), ".chromeprof") + "", f"--window-size={W},{H}", "--hide-scrollbars",
                             "--autoplay-policy=no-user-gesture-required", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        ws_url = None
        for _ in range(50):
            try:
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
                pages = [t for t in tabs if t.get("type") == "page"]
                if pages:
                    ws_url = pages[0]["webSocketDebuggerUrl"]; break
            except Exception:
                pass
            time.sleep(0.2)
        ws = websocket.create_connection(ws_url, timeout=60)
        mid = [0]
        def call(method, **params):
            mid[0] += 1
            ws.send(json.dumps({"id": mid[0], "method": method, "params": params}))
            while True:
                msg = json.loads(ws.recv())
                if msg.get("method") == "Runtime.consoleAPICalled":
                    args = msg["params"]["args"]
                    print("CONSOLE:", " ".join(str(a.get("value", a.get("description", ""))) for a in args)[:400])
                elif msg.get("method") == "Runtime.exceptionThrown":
                    print("EXCEPTION:", json.dumps(msg["params"]["exceptionDetails"])[:800])
                if msg.get("id") == mid[0]:
                    return msg.get("result", msg.get("error"))
        call("Runtime.enable"); call("Page.enable"); call("Network.enable"); call("Network.setCacheDisabled", cacheDisabled=True)
        call("Emulation.setDeviceMetricsOverride", width=W, height=H, deviceScaleFactor=1, mobile=False)
        for step in plan:
            op = step[0]
            if op == "nav":
                call("Page.navigate", url=step[1])
            elif op == "wait":
                t_end = time.time() + step[1]
                while time.time() < t_end:
                    call("Runtime.evaluate", expression="1")
                    time.sleep(0.1)
            elif op == "eval":
                r = call("Runtime.evaluate", expression=step[1], returnByValue=True, awaitPromise=True)
                print("EVAL:", json.dumps(r.get("result", r).get("value", r.get("result")))[:1500])
            elif op in ("down", "up"):
                code = step[1]
                call("Runtime.evaluate", expression=f"window.dispatchEvent(new KeyboardEvent('key{op}', {{code: '{code}', key: '{code}'}}))")
            elif op == "press":
                code = step[1]
                call("Runtime.evaluate", expression=f"window.dispatchEvent(new KeyboardEvent('keydown', {{code: '{code}', key: '{code}'}}))")
                time.sleep(step[2] if len(step) > 2 else 0.12)
                call("Runtime.evaluate", expression=f"window.dispatchEvent(new KeyboardEvent('keyup', {{code: '{code}', key: '{code}'}}))")
            elif op == "shot":
                r = call("Page.captureScreenshot", format="png")
                open(step[1], "wb").write(base64.b64decode(r["data"]))
                print("SHOT", step[1])
        ws.close()
    finally:
        proc.terminate()
        try: proc.wait(5)
        except Exception: proc.kill()

main()
