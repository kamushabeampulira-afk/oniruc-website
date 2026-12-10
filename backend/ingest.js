const { TextLoader } = require("langchain/document_loaders/fs/text");
const { RecursiveCharacterTextSplitter } = require("langchain/text_splitter");
const {
  HuggingFaceInferenceEmbeddings,
} = require("@langchain/community/embeddings/hf");
const { PineconeStore } = require("@langchain/pinecone");
const { Pinecone } = require("@pinecone-database/pinecone");
require("dotenv").config();

async function ingestData() {
  try {
    const pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
    const indexName = "oniruc-index"; // We use a NEW index for this project

    const existingIndexes = await pinecone.listIndexes();
    const indexExists = existingIndexes.indexes?.some(
      (idx) => idx.name === indexName,
    );

    if (!indexExists) {
      console.log(`Index "${indexName}" does not exist, creating...`);
      await pinecone.createIndex({
        name: indexName,
        dimension: 768,
        metric: "cosine",
        spec: { serverless: { cloud: "aws", region: "us-east-1" } },
      });
      console.log(
        "✅ Index created! Waiting 10 seconds for it to initialize...",
      );
      await new Promise((resolve) => setTimeout(resolve, 10000));
    }

    const loader = new TextLoader("./data/ONIRUC_INFO.txt");
    const docs = await loader.load();

    const textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 500,
      chunkOverlap: 50,
    });
    const splitDocs = await textSplitter.splitDocuments(docs);

    const embeddings = new HuggingFaceInferenceEmbeddings({
      apiKey: process.env.HUGGINGFACEHUB_API_KEY,
      model: "BAAI/bge-base-en-v1.5",
    });

    const pineconeIndex = pinecone.Index(indexName);

    console.log("Ingesting ONIRUC data... please wait.");
    await PineconeStore.fromDocuments(splitDocs, embeddings, { pineconeIndex });

    console.log("✅ ONIRUC Data successfully ingested into Pinecone!");
  } catch (error) {
    console.error("Error ingesting data:", error);
  }
}

ingestData();
