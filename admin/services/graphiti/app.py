"""
Long-term memory for the backend: a small HTTP service around graphiti-core.

Graphiti's model calls (chat and embeddings) go back to the backend (BACKEND_URL), which runs them through the company's
chosen combo and embedding model. Each company gets its own Graphiti client whose API key is the tenant token the backend
sent, so the backend knows whose settings to use. Only the backend may call this service (X-Graphiti-Secret).
"""
import asyncio
import hmac
import os
from collections import Counter
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import Depends, FastAPI, Header, HTTPException
from graphiti_core import Graphiti
from graphiti_core.cross_encoder.openai_reranker_client import OpenAIRerankerClient
from graphiti_core.driver.neo4j_driver import Neo4jDriver
from graphiti_core.edges import EntityEdge
from graphiti_core.embedder.openai import OpenAIEmbedder, OpenAIEmbedderConfig
from graphiti_core.errors import GroupsEdgesNotFoundError
from graphiti_core.llm_client.config import LLMConfig
from graphiti_core.llm_client.openai_generic_client import OpenAIGenericClient
from graphiti_core.nodes import EntityNode, EpisodeType
from pydantic import BaseModel

SECRET = os.environ['GRAPHITI_SECRET']
BACKEND_URL = os.environ['BACKEND_URL']
EMBEDDING_DIM = int(os.getenv('EMBEDDING_DIM', '768'))
driver = Neo4jDriver(os.environ['NEO4J_URI'], os.environ['NEO4J_USER'], os.environ['NEO4J_PASSWORD'])
clients: dict[str, Graphiti] = {}


def graphiti(tenant: str) -> Graphiti:
    """One client per company; all share the Neo4j driver."""
    if tenant not in clients:
        llm_config = LLMConfig(api_key=tenant, base_url=BACKEND_URL, model='combo', small_model='combo')
        clients[tenant] = Graphiti(
            graph_driver=driver,
            # json_object: the JSON format goes into the prompt text, so a combo (which only sees text) can follow it.
            llm_client=OpenAIGenericClient(config=llm_config, structured_output_mode='json_object'),
            embedder=OpenAIEmbedder(OpenAIEmbedderConfig(api_key=tenant, base_url=BACKEND_URL, embedding_model='embedding', embedding_dim=EMBEDDING_DIM)),
            # Only reranking search recipes use it; this service searches with the default (no model call).
            cross_encoder=OpenAIRerankerClient(config=llm_config),
        )
    return clients[tenant]


class Episode(BaseModel):
    tenant: str
    group_id: str
    name: str
    body: str
    source: str
    at: datetime


# ponytail: in-memory queue, one episode at a time; queued episodes are lost on restart. Persist them if that matters.
queue: asyncio.Queue[Episode] = asyncio.Queue()
pending: Counter[str] = Counter()  # group_id -> episodes not turned into facts yet


async def worker():
    while True:
        ep = await queue.get()
        try:
            await graphiti(ep.tenant).add_episode(
                name=ep.name, episode_body=ep.body, source_description=ep.source,
                reference_time=ep.at, source=EpisodeType.message, group_id=ep.group_id,
            )
        except Exception as e:  # one bad episode must not stop the queue
            print(f'Episode for {ep.group_id} failed: {e!r}', flush=True)
        finally:
            pending[ep.group_id] -= 1


@asynccontextmanager
async def lifespan(_: FastAPI):
    await graphiti('setup').build_indices_and_constraints()
    clients.pop('setup')
    task = asyncio.create_task(worker())
    yield
    task.cancel()
    await driver.close()


def auth(x_graphiti_secret: str = Header('')):
    if not hmac.compare_digest(x_graphiti_secret, SECRET):
        raise HTTPException(401, 'Bad X-Graphiti-Secret')


app = FastAPI(lifespan=lifespan, dependencies=[Depends(auth)])


@app.get('/health')
async def health():
    return {'pending': sum(pending.values())}


@app.post('/episodes', status_code=202)
async def add_episode(ep: Episode):
    pending[ep.group_id] += 1
    await queue.put(ep)
    return {'pending': pending[ep.group_id]}


class FactQuery(BaseModel):
    tenant: str
    group_id: str
    query: str = ''
    limit: int = 20


def iso(d: datetime | None):
    return d.isoformat() if d else None


@app.post('/facts')
async def facts(q: FactQuery):
    """With a query: the facts most relevant to it. Without: the newest facts."""
    if q.query:
        edges = await graphiti(q.tenant).search(q.query, group_ids=[q.group_id], num_results=q.limit)
    else:
        try:
            edges = await EntityEdge.get_by_group_ids(driver, [q.group_id], limit=500)
        except GroupsEdgesNotFoundError:
            edges = []
        edges = sorted(edges, key=lambda e: e.created_at, reverse=True)[: q.limit]
    return {
        'pending': pending[q.group_id],
        'facts': [
            {'uuid': e.uuid, 'fact': e.fact, 'valid_at': iso(e.valid_at), 'invalid_at': iso(e.invalid_at),
             'expired_at': iso(e.expired_at), 'created_at': iso(e.created_at)}
            for e in edges
        ],
    }


@app.delete('/groups/{group_id}')
async def forget(group_id: str):
    # Entities, episodes and communities of the group; DETACH DELETE takes their facts (edges) with them.
    await EntityNode.delete_by_group_id(driver, group_id)
    return {'ok': True}
