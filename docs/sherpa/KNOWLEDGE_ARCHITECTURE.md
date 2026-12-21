# SHErpa knowledge architecture

Current retrieval uses the owned host embedder (`BAAI/bge-small-en-v1.5`) plus existing `support_knowledge_base` and listing search RPCs.

Live price, stock, cart, and order answers must come from transactional APIs, not from generated text.

A separate pgvector rebuild was not required for this pass.
