import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Kept — Stop chasing your team for updates";

/**
 * Inter, embedded so social previews match the brand exactly.
 * Loaded once at build time; resolved from the repo when available and
 * falling back to the bundled default if the files are missing.
 */
async function loadFonts() {
  const dir = path.join(process.cwd(), "src/app/assets/fonts");
  const fonts: Array<{
    name: string;
    data: Buffer;
    weight: 400 | 600 | 700;
    style: "normal";
  }> = [];
  const weights = [400, 600, 700] as const;
  for (const weight of weights) {
    try {
      const data = await readFile(path.join(dir, `inter-${weight}.ttf`));
      fonts.push({ name: "Inter", data, weight, style: "normal" });
    } catch {
      // Font file missing (e.g. stripped checkout) — ImageResponse falls
      // back to its bundled default face.
    }
  }
  return fonts;
}

export default async function OpengraphImage() {
  const fonts = await loadFonts();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(160deg, #10131b 0%, #151a26 60%, #10131b 100%)",
          position: "relative",
          fontFamily: "Inter",
        }}
      >
        {/* Grid texture */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, black 20%, transparent 75%)",
          }}
        />

        {/* Brand */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: "#2b54d6",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              fontSize: 40,
              fontWeight: 700,
            }}
          >
            K
          </div>
          <div style={{ color: "#f2f4f8", fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>
            Kept
          </div>
        </div>

        {/* Headline */}
        <div
          style={{
            marginTop: 44,
            color: "#f2f4f8",
            fontSize: 68,
            fontWeight: 700,
            letterSpacing: -2.5,
            textAlign: "center",
            lineHeight: 1.1,
          }}
        >
          Stop chasing your team
        </div>
        <div
          style={{
            color: "#f2f4f8",
            fontSize: 68,
            fontWeight: 700,
            letterSpacing: -2.5,
            textAlign: "center",
            lineHeight: 1.1,
          }}
        >
          for updates.
        </div>

        {/* Subline */}
        <div
          style={{
            marginTop: 32,
            color: "#9aa3b5",
            fontSize: 26,
            textAlign: "center",
            fontWeight: 400,
          }}
        >
          Know what everyone owns. See what changed. Keep what you promised.
        </div>

        {/* Mini admin overview card */}
        <div
          style={{
            marginTop: 52,
            display: "flex",
            gap: 14,
          }}
        >
          {[
            { label: "CLEARED TODAY", value: "4/5", color: "#34b391" },
            { label: "BLOCKED", value: "1", color: "#e0587a" },
            { label: "COMMITMENTS", value: "2", color: "#e0a33e" },
            { label: "NEEDS RESPONSE", value: "1", color: "#5b8def" },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                padding: "18px 26px",
                borderRadius: 14,
                background: "rgba(255,255,255,0.045)",
                border: "1px solid rgba(255,255,255,0.09)",
              }}
            >
              <div
                style={{
                  color: stat.color,
                  fontSize: 30,
                  fontWeight: 700,
                }}
              >
                {stat.value}
              </div>
              <div
                style={{
                  marginTop: 6,
                  color: "#8b93a5",
                  fontSize: 12,
                  letterSpacing: 1.5,
                  fontWeight: 400,
                }}
              >
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
