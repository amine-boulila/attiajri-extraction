import express from "express";
import path from "path";
import fs from "fs";
import net from "net";
import { Buffer } from "node:buffer";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedBackendUrl: string | null = null;

async function getBackendUrl(): Promise<string> {
  if (cachedBackendUrl) return cachedBackendUrl;

  const candidates = [
    process.env.BACKEND_URL,
    "http://backend:8001",
    "http://host.docker.internal:8001",
    "http://localhost:8001",
    "http://localhost:8000",
  ].filter(Boolean) as string[];

  for (const target of candidates) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${target}/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        cachedBackendUrl = target;
        console.log(`[Backend Proxy] Successfully connected to backend at ${target}`);
        return target;
      }
    } catch {}
  }

  return process.env.BACKEND_URL || "http://backend:8001";
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "25mb" }));

  // Serve raw PDF files from watcher/incoming
  app.get("/pdf-serve/:filename(*)", (req, res) => {
    const rawName = req.params.filename || "";
    const cleanName = decodeURIComponent(rawName.split("?")[0].split("#")[0]);
    const filenameOnly = path.basename(cleanName);

    const candidateDirs = [
      "/app/incoming",
      "/watcher/incoming",
      path.resolve(process.cwd(), "../watcher/incoming"),
      path.resolve(__dirname, "../watcher/incoming"),
    ];

    let targetPath: string | null = null;
    for (const dir of candidateDirs) {
      const fullPath = path.join(dir, filenameOnly);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        targetPath = fullPath;
        break;
      }
    }

    if (targetPath) {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(filenameOnly)}"`);
      return res.sendFile(targetPath);
    } else {
      return res.status(404).send(`PDF file "${filenameOnly}" not found in watcher/incoming/`);
    }
  });

  // Endpoint to save files directly into watcher/incoming directory for Watcher & Worker automated processing
  app.post("/api/upload", (req, res) => {
    try {
      const { filename, fileBase64 } = req.body;
      if (!filename || !fileBase64) {
        return res.status(400).json({ error: "Missing filename or fileBase64" });
      }

      const filenameOnly = path.basename(filename);
      const candidateDirs = [
        "/app/incoming",
        "/watcher/incoming",
        path.resolve(process.cwd(), "../watcher/incoming"),
        path.resolve(__dirname, "../watcher/incoming"),
      ];

      let targetDir: string | null = null;
      for (const dir of candidateDirs) {
        if (fs.existsSync(dir)) {
          targetDir = dir;
          break;
        }
      }

      if (!targetDir) {
        targetDir = "/app/incoming";
        fs.mkdirSync(targetDir, { recursive: true });
      }

      const fileBuffer = Buffer.from(fileBase64.replace(/^data:.*?;base64,/, ""), "base64");
      const targetFilePath = path.join(targetDir, filenameOnly);
      if (fs.existsSync(targetFilePath)) {
        try {
          fs.unlinkSync(targetFilePath);
        } catch {}
      }
      fs.writeFileSync(targetFilePath, fileBuffer);

      console.log(`[Upload API] Saved ${filenameOnly} into ${targetFilePath}`);
      return res.json({ success: true, filename: filenameOnly, path: targetFilePath });
    } catch (err: any) {
      console.error("[Upload API Error]", err);
      return res.status(500).json({ error: err.message || "Failed to save file" });
    }
  });

  // Initialize Gemini client lazily
  let aiClient: GoogleGenAI | null = null;
  function getGenAI() {
    if (!aiClient) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY environment variable is missing.");
      }
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
    return aiClient;
  }

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // AI Document Extraction Endpoint
  app.post("/api/extract", async (req, res) => {
    try {
      const { textContent, fileBase64, mimeType } = req.body;

      if (!textContent && !fileBase64) {
        return res.status(400).json({ error: "Missing textContent or fileBase64" });
      }

      const ai = getGenAI();

      const prompt = `Vous êtes le système d'intelligence artificielle de traitement de documents hypothécaires (crédit immobilier) pour Attijari Bank.
Analyse le document fourni (texte ou image/PDF) et extrais les informations clés sous forme de structure JSON stricte.

Chaque champ doit comporter la valeur extraite et un score de confiance estimé en pourcentage (0 à 100%).
Si une information est ambiguë ou manuscrite/peu claire, indique une note d'avertissement.

Champs à extraire :
- borrowerName: Nom complet de l'emprunteur
- propertyAddress: Adresse complète du bien immobilier
- loanAmount: Montant du prêt en Dinars Tunisiens (TND) (ex: "450,000")
- surfaceArea: Surface du bien en m² (ex: "124.5 m²")
- constructionDate: Année ou date de construction (ex: "1982")
- propertyType: Type de bien (Appartement résidentiel, Villa, Espace commercial, Terrain, etc.)
- documentRef: Référence du document (ex: "ATTI-2024-XP902")
- overallConfidence: Score global de confiance (ex: 94)
- notes: Remarques éventuelles sur la qualité du document ou zones d'ambiguïté.`;

      const contents: any[] = [];

      if (fileBase64 && mimeType) {
        contents.push({
          inlineData: {
            data: fileBase64,
            mimeType: mimeType,
          },
        });
      }

      if (textContent) {
        contents.push({
          text: `Document text: \n${textContent}`,
        });
      }

      contents.push({ text: prompt });

      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              borrowerName: {
                type: Type.OBJECT,
                properties: {
                  value: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
                required: ["value", "confidence"],
              },
              propertyAddress: {
                type: Type.OBJECT,
                properties: {
                  value: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
                required: ["value", "confidence"],
              },
              loanAmount: {
                type: Type.OBJECT,
                properties: {
                  value: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
                required: ["value", "confidence"],
              },
              surfaceArea: {
                type: Type.OBJECT,
                properties: {
                  value: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  warning: { type: Type.STRING },
                },
                required: ["value", "confidence"],
              },
              constructionDate: {
                type: Type.OBJECT,
                properties: {
                  value: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
                required: ["value", "confidence"],
              },
              propertyType: {
                type: Type.OBJECT,
                properties: {
                  value: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
                required: ["value", "confidence"],
              },
              documentRef: {
                type: Type.STRING,
              },
              overallConfidence: {
                type: Type.NUMBER,
              },
              notes: {
                type: Type.STRING,
              },
            },
            required: [
              "borrowerName",
              "propertyAddress",
              "loanAmount",
              "surfaceArea",
              "constructionDate",
              "propertyType",
              "overallConfidence",
            ],
          },
        },
      });

      const jsonResult = JSON.parse(response.text || "{}");
      return res.json({ success: true, extraction: jsonResult });
    } catch (err: any) {
      console.error("Extraction error:", err);
      return res.status(500).json({
        error: err.message || "Failed to analyze document with AI",
      });
    }
  });

  // Proxy unhandled REST API requests (/api/documents, /api/statistics, etc.) to FastAPI backend
  app.use("/api", async (req, res) => {
    try {
      const backendBase = await getBackendUrl();
      const backendPath = req.originalUrl.replace(/^\/api/, "");
      const targetUrl = `${backendBase}${backendPath}`;

      const headers: Record<string, string> = {};
      if (req.headers["content-type"]) {
        headers["content-type"] = req.headers["content-type"] as string;
      }

      const init: RequestInit = {
        method: req.method,
        headers,
      };

      if (["POST", "PUT", "PATCH"].includes(req.method) && req.body && Object.keys(req.body).length > 0) {
        init.body = JSON.stringify(req.body);
      }

      const backendRes = await fetch(targetUrl, init);
      res.status(backendRes.status);

      const contentType = backendRes.headers.get("content-type");
      if (contentType) {
        res.setHeader("Content-Type", contentType);
      }

      const bodyText = await backendRes.text();
      return res.send(bodyText);
    } catch (err: any) {
      console.warn(`[API Proxy Error] ${req.method} ${req.originalUrl} failed: ${err.message}`, err.cause || "");
      return res.status(502).json({ error: "Backend service unreachable" });
    }
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Attijari Bank Document Intelligence running on http://0.0.0.0:${PORT}`);
  });

  // Proxy WebSocket upgrade requests (/ws/documents) to FastAPI backend
  server.on("upgrade", async (req, socket, head) => {
    if (req.url?.startsWith("/ws")) {
      try {
        const backendBase = await getBackendUrl();
        const urlObj = new URL(backendBase);
        const targetHost = urlObj.hostname;
        const targetPort = parseInt(urlObj.port || "8001", 10);

        const clientSocket = net.connect(targetPort, targetHost, () => {
          clientSocket.write(
            `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n` +
            Object.entries(req.headers)
              .map(([k, v]) => `${k}: ${v}`)
              .join("\r\n") +
            "\r\n\r\n"
          );
          if (head && head.length) clientSocket.write(head);
          socket.pipe(clientSocket);
          clientSocket.pipe(socket);
        });

        clientSocket.on("error", () => socket.destroy());
        socket.on("error", () => clientSocket.destroy());
      } catch (err) {
        socket.destroy();
      }
    }
  });
}

startServer().catch((err) => {
  console.error("FATAL: Error starting server:", err);
  process.exit(1);
});
