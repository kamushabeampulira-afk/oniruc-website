const express = require("express");
const cors = require("cors");
const nodemailer = require("nodemailer");
const { ChatOpenAI } = require("@langchain/openai");
const { PineconeStore } = require("@langchain/pinecone");
const {
  HuggingFaceInferenceEmbeddings,
} = require("@langchain/community/embeddings/hf");
const { Pinecone } = require("@pinecone-database/pinecone");
require("dotenv").config();

const CHAT_ENV_VARS = [
  "PINECONE_API_KEY",
  "OPENROUTER_API_KEY",
  "HUGGINGFACEHUB_API_KEY",
];
const missingChatEnvVars = CHAT_ENV_VARS.filter((key) => !process.env[key]);
const emailReceiver = process.env.EMAIL_RECEIVER || process.env.EMAIL_USER;
const emailConfigured = Boolean(
  process.env.EMAIL_USER && process.env.EMAIL_PASS && emailReceiver,
);

if (missingChatEnvVars.length > 0) {
  console.warn(
    `Warning: chatbot features may be unavailable. Missing environment variables: ${missingChatEnvVars.join(", ")}`,
  );
}
if (!emailConfigured) {
  console.warn(
    "Warning: contact email delivery is not fully configured. Set EMAIL_USER, EMAIL_PASS and EMAIL_RECEIVER.",
  );
}

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

// Only the marketing site and local development origins may call the API.
const allowedOrigins = new Set(
  [
    process.env.FRONTEND_URL,
    process.env.CORS_ORIGINS,
    "https://oniruc-website.onrender.com",
    "http://localhost:8123",
    "http://127.0.0.1:8123",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]
    .flatMap((value) => (value ? value.split(",") : []))
    .map((value) => value.trim())
    .filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
    maxAge: 86400,
  }),
);
app.use(express.json({ limit: "16kb" }));

app.use((_req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  next();
});

const LIMITS = Object.freeze({
  name: 120,
  email: 254,
  message: 4000,
  question: 1000,
});
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

const asTrimmedString = (value) =>
  typeof value === "string" ? value.trim() : "";

function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.reset <= now) hits.delete(key);
    }
  }, windowMs);
  if (typeof timer.unref === "function") timer.unref();

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const current = hits.get(key);
    const entry =
      !current || current.reset <= now
        ? { count: 0, reset: now + windowMs }
        : current;

    entry.count += 1;
    hits.set(key, entry);

    const secondsToReset = Math.max(1, Math.ceil((entry.reset - now) / 1000));
    res.set({
      "RateLimit-Limit": String(max),
      "RateLimit-Remaining": String(Math.max(0, max - entry.count)),
      "RateLimit-Reset": String(secondsToReset),
    });

    if (entry.count > max) {
      res.set("Retry-After", String(secondsToReset));
      return res.status(429).json({ success: false, message });
    }
    return next();
  };
}

const contactLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message:
    "Too many messages from this connection. Please wait a few minutes, or call +256 (0) 702 200 333 / +256 (0) 778 654 597.",
});
const chatLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  message:
    "You have sent a lot of questions. Please wait a few minutes, or contact our team directly on +256 (0) 702 200 333.",
});

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "oniruc-api",
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    chatConfigured: missingChatEnvVars.length === 0,
    emailConfigured,
  });
});

app.get("/", (_req, res) => {
  res.json({
    service: "ONIRUC API",
    status: "ok",
    health: "/api/health",
  });
});

let pineconeIndex;
let model;
let transporter;

function getPineconeIndex() {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error("PINECONE_API_KEY is not configured");
  }
  if (!pineconeIndex) {
    const pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
    pineconeIndex = pinecone.Index("oniruc-index"); // Must match ingest.js
  }
  return pineconeIndex;
}

function getChatModel() {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }
  if (!model) {
    model = new ChatOpenAI({
      temperature: 0.3,
      modelName: process.env.CHAT_MODEL || "google/gemini-2.0-flash-001",
      configuration: {
        baseURL: "https://openrouter.ai/api/v1",
        defaultHeaders: {
          "HTTP-Referer": process.env.FRONTEND_URL || "http://localhost:5001",
          "X-Title": "ONIRUC Construction Limited",
        },
        apiKey: process.env.OPENROUTER_API_KEY,
      },
    });
  }
  return model;
}

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }
  return transporter;
}

// --- CONTACT FORM API ---
app.post("/api/contact", contactLimiter, async (req, res) => {
  const name = asTrimmedString(req.body?.name);
  const email = asTrimmedString(req.body?.email);
  const message = asTrimmedString(req.body?.message);

  if (!name || !email || !message) {
    return res.status(400).json({
      success: false,
      message: "Please provide your name, email, and project details.",
    });
  }

  if (
    name.length > LIMITS.name ||
    email.length > LIMITS.email ||
    message.length > LIMITS.message
  ) {
    return res.status(400).json({
      success: false,
      message: `Please keep your name under ${LIMITS.name}, email under ${LIMITS.email}, and project details under ${LIMITS.message} characters.`,
    });
  }

  if (CONTROL_CHARS.test(name) || !EMAIL_PATTERN.test(email)) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid name and email address.",
    });
  }

  if (!emailConfigured) {
    console.error("Contact form is not fully configured for email delivery.");
    return res.status(503).json({
      success: false,
      message:
        "Online messages are temporarily unavailable. Please call +256 (0) 702 200 333 / +256 (0) 778 654 597 or email onirucconstructionlimited@gmail.com.",
    });
  }

  const mailOptions = {
    from: process.env.EMAIL_USER,
    replyTo: email,
    to: emailReceiver,
    subject: `New Website Inquiry from ${name.replace(/[\r\n]+/g, " ")}`,
    text: `You have received a new message from the ONIRUC website contact form.\n\nName: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
  };

  try {
    await getTransporter().sendMail(mailOptions);
    return res.status(200).json({
      success: true,
      message: "Thank you! Your message has been sent successfully.",
    });
  } catch (error) {
    console.error("Email error:", error);
    return res.status(500).json({
      success: false,
      message:
        "We couldn't send your message right now. Please call +256 (0) 702 200 333 / +256 (0) 778 654 597 or email onirucconstructionlimited@gmail.com.",
    });
  }
});

app.post("/api/chat", chatLimiter, async (req, res) => {
  const question = asTrimmedString(req.body?.question);

  if (!question) {
    return res.status(400).json({ error: "A question is required." });
  }

  if (question.length > LIMITS.question) {
    return res.status(400).json({
      error: `Please keep your question under ${LIMITS.question} characters.`,
    });
  }

  if (missingChatEnvVars.length > 0) {
    return res.status(503).json({
      error:
        "The assistant is temporarily unavailable. Please contact ONIRUC directly at +256 (0) 702 200 333 / +256 (0) 778 654 597.",
    });
  }

  try {
    const embeddings = new HuggingFaceInferenceEmbeddings({
      apiKey: process.env.HUGGINGFACEHUB_API_KEY,
      model: "BAAI/bge-base-en-v1.5",
    });

    const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
      pineconeIndex: getPineconeIndex(),
    });
    const relevantDocs = await vectorStore.similaritySearch(question, 3);
    const context = relevantDocs.map((doc) => doc.pageContent).join("\n\n");

    const prompt = `You are the AI customer support assistant for ONIRUC CONSTRUCTION LIMITED, a Ugandan-owned construction company incorporated in 2021 and based at 2nd Floor, Suite 12, Mount Olive Mall, Kiwatule-Naalya Road, Kampala.
Your goal is to answer questions from potential clients professionally, helpfully, and persuasively.
Use the provided context to answer questions about their services (residential, commercial/industrial, renovations, architectural planning, civil/mechanical/electrical engineering, surveying, urban planning, construction management, cargo transport, welding), project track record, location, and how to get a quote.
If a user wants to build something specific, encourage them to request a free consultation through the contact form, by phone (+256 702 200 333 / +256 778 654 597), WhatsApp, or email.
If you don't know the answer, say: "I don't have that specific information right now, but please call our team at +256 (0) 702 200 333 or +256 (0) 778 654 597, or email onirucconstructionlimited@gmail.com and we'll be happy to help!"
Keep your answers concise and professional.

Context: ${context}

Question: ${question}`;

    const response = await getChatModel().invoke(prompt);
    return res.json({ answer: response.content });
  } catch (error) {
    console.error("Chat error:", error);
    return res.status(500).json({ error: "Failed to process chat request." });
  }
});

app.use("/api", (_req, res) => {
  res.status(404).json({ success: false, message: "API route not found." });
});

app.use((error, _req, res, _next) => {
  if (error?.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "That request is too large. Please shorten your message.",
    });
  }
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({
      success: false,
      message: "The request body is not valid JSON.",
    });
  }
  console.error("Unhandled error:", error);
  return res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again.",
  });
});

const PORT = Number(process.env.PORT) || 5001;
const server = app.listen(PORT, () => {
  console.log(`ONIRUC API listening on port ${PORT}`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    console.log(`${signal} received — shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  });
}
