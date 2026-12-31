
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="STOCK-AURA ERP API",
    description="Smart Inventory. Smarter Business.",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174","https://stock-aura-erp.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {
        "message": "STOCK-AURA ERP API is running",
        "status": "success"
    }

@app.get("/health")
def health():
    return {"status": "healthy"}
