import { ImageResponse } from "next/og";

export const alt =
  "ParrotRank — Open-Source Agentic AI Search Visibility (AEO/GEO) & SEO Growth Engine";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const FEATURES = [
  "Daily Multi-LLM SoV",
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
          backgroundColor: "#09090B",
          backgroundImage:
            "radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.08), transparent 55%)",
          color: "#FAFAFA",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "12px",
                backgroundColor: "#111114",
                border: "1px solid rgba(255, 255, 255, 0.14)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="30"
                height="30"
                viewBox="0 0 36 36"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M8 26C8 14.5 14.5 7 24 7C26.5 7 28.5 8.8 28.5 11.2C28.5 13.8 26.8 15.8 24.4 16.5C21.2 17.4 19 20 19 23.4V29H11.5C9.5 29 8 27.6 8 26Z"
                  fill="#FAFAFA"
                />
                <path
                  d="M24.2 11.4C27.2 11.4 29.8 13 30.8 15.6C28.3 15.9 26.1 15.2 24.4 13.8L24.2 11.4Z"
                  fill="#A1A1AA"
                />
                <circle cx="21.2" cy="12.2" r="2.1" fill="#09090B" />
              </svg>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: "32px",
                fontWeight: 700,
                letterSpacing: "-0.035em",
              }}
            >
              <span style={{ color: "#FAFAFA" }}>Parrot</span>
              <span style={{ color: "#A1A1AA" }}>Rank</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              borderRadius: "999px",
              border: "1px solid rgba(255, 255, 255, 0.14)",
              backgroundColor: "rgba(255, 255, 255, 0.04)",
              padding: "9px 18px",
              fontSize: "16px",
              fontWeight: 600,
              color: "#D4D4D8",
              letterSpacing: "0.02em",
            }}
          >
            OPEN-SOURCE AGPLv3 · AGENT-FIRST AEO
          </div>
        </div>

        {/* Center headline */}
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
              fontWeight: 700,
              lineHeight: 1.06,
              letterSpacing: "-0.04em",
            }}
          >
            <span style={{ color: "#FAFAFA" }}>
              Own how AI search
            </span>
            <span style={{ color: "#A1A1AA" }}>
              recommends your brand.
            </span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "24px",
              lineHeight: 1.4,
              color: "#A1A1AA",
              maxWidth: "900px",
            }}
          >
            Daily ChatGPT, Perplexity, Claude &amp; Google AIO Share-of-Voice,
            off-site citation radar, hosted /llms.txt, and safe GitHub PRs.
          </div>
        </div>

        {/* Bottom feature pills */}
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
                  borderRadius: "10px",
                  border: "1px solid #232329",
                  backgroundColor: "#111114",
                  padding: "10px 16px",
                  fontSize: "16px",
                  fontWeight: 500,
                  color: "#E4E4E7",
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
              fontWeight: 600,
              color: "#FAFAFA",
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
