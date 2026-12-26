// What a person pastes to run Forge at home. .github/workflows/install.yml
// runs these very lines on each system.
const FILE = "https://raw.githubusercontent.com/Deepnar/presentation-forge/main/compose.yaml";
const START = "docker compose up -d --wait";
const UNIX = ["mkdir forge && cd forge", `curl -fsSLO ${FILE}`, START];

export const LINES = { windows: ["mkdir forge; cd forge", `curl.exe -fsSLO ${FILE}`, START], mac: UNIX, linux: UNIX };
