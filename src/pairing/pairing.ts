import {
  createElement as h,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from "react";
import { QRCodeSVG } from "qrcode.react";
import jsQR from "jsqr";
import { render, icon, type Run } from "../ui";
import { type Network, type Pair } from "../network";
function Scanner({ read }: { read: (data: string) => void }) {
  const video = useRef<HTMLVideoElement>(null),
    [msg, note] = useState("Allow camera or choose a QR photo.");
  useEffect(() => {
    let off = false,
      stream: MediaStream | undefined,
      timer: number;
    const v = video.current!;
    async function run() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 } },
          audio: false,
        });
        if (off) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        v.srcObject = stream;
        await v.play();
        if (off) return;
        note("Fit the whole QR inside the camera.");
        timer = setInterval(() => {
          if (v.videoWidth && decode(v, v.videoWidth, v.videoHeight))
            clearInterval(timer);
        }, 350);
      } catch {
        note("Camera unavailable. Use a QR photo.");
      }
    }
    run();
    return () => {
      off = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  function decode(img: CanvasImageSource, w: number, h: number) {
    const c = document.createElement("canvas"),
      r = Math.min(1, 1300 / Math.max(w, h));
    c.width = w * r;
    c.height = h * r;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const qr = jsQR(
      ctx.getImageData(0, 0, c.width, c.height).data,
      c.width,
      c.height,
      { inversionAttempts: "dontInvert" },
    );
    if (qr) {
      read(qr.data);
      return true;
    }
  }
  async function photo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const b = await createImageBitmap(file);
      if (!decode(b, b.width, b.height))
        note("QR unclear. Try a closer photo.");
      b.close();
    } catch {
      note("Choose a clear photo.");
    }
  }
  return render("scanner", {
    slots: { message: msg },
    props: { camera: { ref: video }, photo: { onChange: photo } },
  });
}
function qr(value: string) {
  return h(QRCodeSVG, {
    value,
    level: "L",
    size: 330,
    marginSize: 4,
    className: "qr",
  });
}
type Props = { net: Network; run: Run };
export function Pairing({ pair, net, run }: Props & { pair: Pair }) {
  const [scan, toggle] = useState(false);
  const { host, data, waiting } = pair;
  const scanning = !waiting && (host ? scan : !data);
  const display = !waiting && !scanning && data;
  const title = waiting
    ? "Connecting…"
    : host
      ? scan
        ? "Scan player reply"
        : "Show to one player"
      : data
        ? "Show reply to host"
        : "Scan host QR";
  return render("pair", {
    slots: {
      title,
      scanner: scanning && h(Scanner, { read: (s) => run(() => net.read(s)) }),
      qr: display && qr(data),
      icon: icon("scan"),
    },
    show: {
      reply: display && host,
      wait: display && !host,
      preparing: !waiting && !scanning && !data,
    },
    actions: { cancel: net.cancel, scan: () => toggle(true) },
  });
}
export function invite(code: string, net: Network, run: Run, cloud?: string) {
  const link = net.inviteLink(),
    online = cloud === "Ready",
    share = online && !!link,
    starting = cloud === "Starting…";
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      const label = document.querySelector<HTMLElement>(".copy-status");
      if (label) {
        label.textContent = "Link copied";
        setTimeout(() => (label.textContent = ""), 2400);
      }
    } catch {
      const field = document.querySelector<HTMLInputElement>(
        'input[aria-label="Room link"]',
      );
      field?.select();
      throw Error("Select the room link and copy it manually.");
    }
  }
  return render("invite", {
    slots: {
      code,
      scan: icon("scan"),
      qr: share && qr(link),

      enableText: starting
        ? "Creating room…"
        : link
          ? "Get room link"
          : "Enable code • online",
    },
    show: { share, codeOnly: online && !link, offline: !online, file: !link },
    props: {
      link: {
        readOnly: true,
        value: link,
        onClick: (e: MouseEvent<HTMLInputElement>) => e.currentTarget.select(),
      },
      enable: { disabled: starting },
    },
    actions: {
      offer: () => run(net.offer),
      enable: () => run(net.enable),
      copy: () => run(copy),
      share: () =>
        run(async () => {
          if (!navigator.share) return copy();
          try {
            await navigator.share({ title: "Mafia", url: link });
          } catch (e) {
            if (!(e instanceof DOMException && e.name === "AbortError"))
              await copy();
          }
        }),
    },
  });
}
