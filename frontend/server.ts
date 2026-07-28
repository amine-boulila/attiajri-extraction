import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "25mb" }));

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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Attijari Bank Document Intelligence running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
