// Tạo icon app từ logo vector: node scripts/make-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
const src = readFileSync("src/components/logo.tsx", "utf8");
const list = (n) => [...src.match(new RegExp(`const ${n} = \\[([\\s\\S]*?)\\];`))[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const one = (n) => src.match(new RegExp(`const ${n} = "([^"]+)"`))[1];
export const svg = (radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="153 231.500 588 588"><rect x="153" y="231.500" width="588" height="588" rx="${radius}" fill="#1b120b"/>${list("GLASS").map((d) => `<path d="${d}" fill="#fff3dc"/>`).join("")}<g fill="none" stroke="#fff3dc" stroke-width="19" stroke-linecap="round" stroke-linejoin="round">${list("STRUTS").map((d) => `<path d="${d}"/>`).join("")}</g><g fill="#f0b24a"><path d="${one("LIQUID")}"/><path d="${one("PILE")}"/><circle cx="450.500" cy="595" r="4.300"/><circle cx="450.500" cy="608.500" r="4.300"/></g></svg>`;
writeFileSync("src/app/icon.svg", svg(133));
await sharp(Buffer.from(svg(0)), { density: 300 }).resize(180).png().toFile("src/app/apple-icon.png");
