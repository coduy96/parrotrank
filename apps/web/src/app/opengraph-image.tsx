import { ImageResponse } from "next/og";

export const alt =
  "ParrotRank — Open-Source Agentic AI Search Visibility (AEO/GEO) & SEO Growth Engine";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const FEATURES = [
  "Daily Multi-LLM SOV",
  "Off-Site Citation Radar",
  "Hosted /llms.txt + Bot Logs",
  "MCP · CLI · n8n · Auto-PR",
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          backgroundColor: "#041E1D",
          backgroundImage:
            "radial-gradient(circle at 88% 16%, rgba(134, 239, 36, 0.22), transparent 46%), radial-gradient(circle at 12% 92%, rgba(46, 201, 40, 0.14), transparent 42%)",
          color: "#F7F6EE",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        {/* Top bar: brand mark + open-source pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "16px",
                backgroundColor: "#072B2A",
                border: "2px solid rgba(198, 255, 77, 0.45)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="36"
                height="36"
                viewBox="0 0 36 36"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M8 26C8 14.5 14.5 7 24 7C26.5 7 28.5 8.8 28.5 11.2C28.5 13.8 26.8 15.8 24.4 16.5C21.2 17.4 19 20 19 23.4V29H11.5C9.5 29 8 27.6 8 26Z"
                  fill="#86EF24"
                />
                <path
                  d="M24.2 11.4C27.2 11.4 29.8 13 30.8 15.6C28.3 15.9 26.1 15.2 24.4 13.8L24.2 11.4Z"
                  fill="#F59E0B"
                />
                <circle cx="21.2" cy="12.2" r="2.1" fill="#041E1D" />
              </svg>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: "34px",
                fontWeight: 800,
                letterSpacing: "-0.035em",
              }}
            >
              <span style={{ color: "#F7F6EE" }}>Parrot</span>
              <span style={{ color: "#C6FF4D" }}>Rank</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              borderRadius: "999px",
              border: "1px solid rgba(134, 239, 36, 0.4)",
              backgroundColor: "rgba(134, 239, 36, 0.12)",
              padding: "10px 20px",
              fontSize: "18px",
              fontWeight: 700,
              color: "#C6FF4D",
              letterSpacing: "0.02em",
            }}
          >
            OPEN-SOURCE AGPLv3 · AGENT-FIRST AEO
          </div>
        </div>

        {/* Center headline + subtitle */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "1020px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "64px",
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.04em",
            }}
          >
            <span style={{ color: "#F7F6EE" }}>
              Get cited #1 in ChatGPT,
            </span>
            <span style={{ color: "#C6FF4D" }}>
              Perplexity, Claude &amp; Google AIO.
            </span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "24px",
              lineHeight: 1.4,
              color: "#9EB9B6",
              maxWidth: "900px",
            }}
          >
            Daily multi-LLM Share-of-Voice monitoring, off-site Reddit &amp;
            GitHub citation radar, dynamic /llms.txt bot analytics, and safe
            GitHub PR execution.
          </div>
        </div>

        {/* Bottom feature pills + domain */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px",
          }}
        >
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            {FEATURES.map((feat) => (
              <div
                key={feat}
                style={{
                  display: "flex",
                  alignItems: "center",
                  borderRadius: "12px",
                  border: "1px solid #124846",
                  backgroundColor: "#072B2A",
                  padding: "10px 16px",
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#F7F6EE",
                }}
              >
                {feat}
              </div>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "20px",
              fontWeight: 700,
              color: "#C6FF4D",
            }}
          >
            parrotrank.com
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
