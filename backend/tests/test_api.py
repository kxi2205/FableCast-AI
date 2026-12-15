import os
import tempfile
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

# Use an isolated temporary SQLite database for tests
_tmp_dir = tempfile.mkdtemp(prefix="lunafable_test_")
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{(Path(_tmp_dir) / 'test.db').as_posix()}"
os.environ["LLM_PROVIDER"] = "demo"

from app.core.database import AsyncSessionLocal, engine, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.seed import seed_starter_data  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
async def setup_test_db():
    await init_db()
    async with AsyncSessionLocal() as db:
        await seed_starter_data(db)
    yield
    await engine.dispose()


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


async def test_health_and_starter_discover(client: AsyncClient):
    res = await client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["app_name"] == "Lunafable AI"
    assert body["active_llm_provider"] == "demo"

    disc = await client.get("/api/characters/discover")
    assert disc.status_code == 200
    bots = disc.json()
    assert len(bots) >= 4
    assert any(b["name"] == "Caelum Vance" for b in bots)


async def test_auth_personas_character_studio_and_multimode_chat(client: AsyncClient):
    # 1. Signup
    signup = await client.post(
        "/api/auth/signup",
        json={
            "username": "founder_khush",
            "email": "founder@lunafable.ai",
            "password": "supersecretpassword",
            "display_name": "Khush",
        },
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create User Persona
    persona = await client.post(
        "/api/personas",
        headers=headers,
        json={
            "name": "Aria of Dusk",
            "description": "A sharp-tongued runaway archivist carrying a stolen cipher ring.",
            "is_default": True,
        },
    )
    assert persona.status_code == 201
    persona_id = persona.json()["id"]

    # 3. Create Character Bot (Basic + Advanced CCv2 fields)
    bot_res = await client.post(
        "/api/characters",
        headers=headers,
        json={
            "name": "Lord Cassian",
            "tagline": "Brooding velvet-voiced rival duke.",
            "short_description": "Aristocratic rival with a secret soft spot.",
            "avatar_url": "/uploads/cassian_portrait.png",
            "greeting": "So you finally showed up, {{user}}.",
            "alternate_greetings": ["Put the dagger away, {{user}}. We have a treaty to sign."],
            "personality_traits": "Witty, guarded, dramatic, secretly honorable",
            "backstory": "Lost his northern estate during the Winter Rebellion.",
            "scenario": "A moonlit conservatory during the royal masquerade.",
            "speaking_style": "Crisp, teasing, aristocratic.",
            "tags": ["romance", "fantasy", "male-lead"],
            "visibility": "public",
            "definition_public": True,
            "allow_story_casting": True,
        },
    )
    assert bot_res.status_code == 201
    bot_id = bot_res.json()["id"]

    # 4. Export & re-import as Character Card V2
    exported = await client.get(f"/api/characters/{bot_id}/export-ccv2", headers=headers)
    assert exported.status_code == 200
    ccv2 = exported.json()
    assert ccv2["spec"] == "chara_card_v2"
    assert ccv2["data"]["name"] == "Lord Cassian"

    imported = await client.post(
        "/api/characters/import-ccv2",
        headers=headers,
        json={"card_json": ccv2, "visibility": "private"},
    )
    assert imported.status_code == 201
    assert imported.json()["avatar_url"] == "/uploads/cassian_portrait.png"
    assert imported.json()["backstory"] == "Lost his northern estate during the Winter Rebellion."
    assert imported.json()["name"] == "Lord Cassian"

    # 5. Start Split Scene Chat (uses default persona + alternate greeting #1)
    chat_res = await client.post(
        "/api/chats",
        headers=headers,
        json={
            "character_id": bot_id,
            "narrative_mode": "split_scene",
            "user_persona_id": persona_id,
            "greeting_index": 1,
        },
    )
    assert chat_res.status_code == 201
    chat = chat_res.json()
    session_id = chat["id"]
    # Opening should have scene narration bubble + character speech bubble with {{user}} expanded to Aria of Dusk
    assert len(chat["messages"]) == 2
    assert chat["messages"][0]["message_type"] == "narration"
    assert "Aria of Dusk" in chat["messages"][1]["content"]

    # 6. Send message in Split Scene mode -> emits separated Speech + Narration bubbles
    send_res = await client.post(
        f"/api/chats/{session_id}/messages",
        headers=headers,
        json={"content": "Why did you summon me here?", "message_type": "speech"},
    )
    assert send_res.status_code == 200
    blocks = send_res.json()["assistant_messages"]
    assert len(blocks) == 2
    assert blocks[0]["message_type"] == "speech"
    assert blocks[1]["message_type"] == "narration"

    # 7. Switch Narrative Mode to User-Led Plot and Classic RP
    patch_res = await client.patch(
        f"/api/chats/{session_id}",
        headers=headers,
        json={"narrative_mode": "classic_rp"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["narrative_mode"] == "classic_rp"

    send_classic = await client.post(
        f"/api/chats/{session_id}/messages",
        headers=headers,
        json={"content": "*I slide the ring onto the table.* Explain yourself.", "message_type": "classic_rp"},
    )
    assert send_classic.status_code == 200
    classic_blocks = send_classic.json()["assistant_messages"]
    assert len(classic_blocks) == 1
    assert classic_blocks[0]["message_type"] == "classic_rp"

    # 8. Regenerate last turn
    regen = await client.post(f"/api/chats/{session_id}/regenerate", headers=headers)
    assert regen.status_code == 200
    assert len(regen.json()) >= 1


async def test_story_studio_hybrid_cast_detection_and_recasting(client: AsyncClient):
    # 1. Seeded showcase story appears in Discover
    disc = await client.get("/api/stories/discover")
    assert disc.status_code == 200
    stories = disc.json()
    assert any(s["title"] == "The Clockwork Masquerade" for s in stories)

    # 2. Sign in as author
    login = await client.post(
        "/api/auth/login",
        json={"identifier": "founder_khush", "password": "supersecretpassword"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # 3. Create new story draft (auto-creates Chapter 1)
    create_res = await client.post(
        "/api/stories",
        headers=headers,
        json={
            "title": "Ashes of the Velvet Throne",
            "synopsis": "A rebel courier and an exiled prince collide during a royal eclipse.",
            "genre": "fantasy",
            "world_lore": "Every century the Red Eclipse weakens the imperial wards.",
            "tags": ["fantasy", "eclipse"],
        },
    )
    assert create_res.status_code == 201
    story = create_res.json()
    story_id = story["id"]
    chapter_id = story["chapters"][0]["id"]

    # 4. Save rich Tiptap HTML in Chapter 1
    ch_update = await client.patch(
        f"/api/stories/{story_id}/chapters/{chapter_id}",
        headers=headers,
        json={
            "title": "The Eclipse Gate",
            "content_html": (
                "<p>Rain hammered the obsidian courtyard as <strong>Damien</strong> stepped out from the shadows. "
                "<em>Damien whispered</em> to the courier waiting by the lantern.</p>"
                "<p>&ldquo;You are late,&rdquo; <u>Lyra</u> said softly, hiding the royal seal inside her cloak. "
                "Lyra smiled when she heard Captain Vane approaching from the staircase.</p>"
            ),
        },
    )
    assert ch_update.status_code == 200
    assert "Damien" in ch_update.json()["content_text"]

    # 5. Author manually adds Lyra in Live Cast Panel
    role_res = await client.post(
        f"/api/stories/{story_id}/roles",
        headers=headers,
        json={
            "slot_type": "female_lead",
            "role_name": "Female Lead",
            "character_name": "Lyra",
            "role_description": "A daring rebel courier carrying the stolen imperial seal.",
            "default_personality": "Clever, bold, street-smart",
            "is_recastable": True,
        },
    )
    assert role_res.status_code == 201
    lyra_role_id = role_res.json()["id"]

    # 6. Run Incremental Chapter Cast Scan -> detects Damien without duplicating Lyra
    scan_res = await client.post(
        f"/api/stories/{story_id}/chapters/{chapter_id}/scan-cast",
        headers=headers,
    )
    assert scan_res.status_code == 200
    scan_data = scan_res.json()
    assert len(scan_data["plot_beats"]) >= 1
    role_names = [r["character_name"] for r in scan_data["roles"]]
    assert "Lyra" in role_names
    assert any("Damien" in n for n in role_names)

    # 7. Prepare Publish Review & Confirm Cast + Publish
    review = await client.post(f"/api/stories/{story_id}/prepare-publish", headers=headers)
    assert review.status_code == 200
    roles_for_confirm = [
        {
            "id": r["id"],
            "slot_type": "male_lead" if "Damien" in r["character_name"] else r["slot_type"],
            "role_name": "Male Lead" if "Damien" in r["character_name"] else r["role_name"],
            "character_name": r["character_name"],
            "role_description": r["role_description"],
            "default_personality": r["default_personality"],
            "is_recastable": True,
            "keep": True,
        }
        for r in review.json()["roles"]
    ]
    pub = await client.post(
        f"/api/stories/{story_id}/publish",
        headers=headers,
        json={"roles": roles_for_confirm},
    )
    assert pub.status_code == 200
    assert pub.json()["status"] == "published"

    # 8. Recast Caelum Vance into Damien's Male Lead slot, leaving Lyra as author's default!
    bots = (await client.get("/api/characters/discover")).json()
    caelum = next(b for b in bots if b["name"] == "Caelum Vance")
    damien_role = next(r for r in pub.json()["roles"] if "Damien" in r["character_name"])

    play_res = await client.post(
        "/api/chats/story",
        headers=headers,
        json={
            "story_id": story_id,
            "cast_assignments": {damien_role["id"]: caelum["id"]},
            "narrative_mode": "split_scene",
        },
    )
    assert play_res.status_code == 201
    play = play_res.json()
    assert play["mode"] == "story_playthrough"
    cast_by_role = {c["role_id"]: c for c in play["active_cast"]}
    assert cast_by_role[damien_role["id"]]["active_name"] == "Caelum Vance"
    assert cast_by_role[damien_role["id"]]["is_recast"] is True
    assert cast_by_role[lyra_role_id]["active_name"] == "Lyra"
    assert cast_by_role[lyra_role_id]["is_recast"] is False

    # 9. Send a turn in the recast story playthrough
    turn = await client.post(
        f"/api/chats/{play['id']}/messages",
        headers=headers,
        json={"content": "I reveal the imperial seal under the lantern light.", "message_type": "narration"},
    )
    assert turn.status_code == 200
    blocks = turn.json()["assistant_messages"]
    assert len(blocks) >= 2
    assert any(b["message_type"] == "speech" for b in blocks)
    assert any(b["message_type"] == "narration" for b in blocks)


async def test_book_import_rag_indexing_and_memory_drawer(client: AsyncClient):
    login = await client.post(
        "/api/auth/login",
        json={"identifier": "founder_khush", "password": "supersecretpassword"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # 1. Upload a multi-chapter .txt short novel
    book_text = (
        "Chapter 1: The Silver Observatory\n"
        "Beneath the frozen dome of Starfall Peak, Arthur adjusted the brass telescope while snow drifted past the archways. "
        "Arthur whispered to Morgana that the comet was returning three days ahead of prophecy.\n\n"
        '"Then we leave tonight," Morgana replied, fastening her crimson cloak and checking the star-compass.\n\n'
        "Chapter 2: The Sunken Vault of Aethel\n"
        "Deep beneath the ice lake lay the Sunken Vault of Aethel, guarded by the Sapphire Astrolabe. "
        "Morgana smiled when she unlocked the rune door, revealing an ancient scroll warning of the Eclipse King.\n"
    ).encode("utf-8")

    imp = await client.post(
        "/api/stories/import",
        headers=headers,
        data={"title": "The Starfall Chronicle", "genre": "fantasy", "auto_extract_cast": "true"},
        files={"file": ("starfall_chronicle.txt", book_text, "text/plain")},
    )
    assert imp.status_code == 201
    imp_data = imp.json()
    assert imp_data["chapters_imported"] == 2
    assert imp_data["chunks_indexed"] >= 2
    assert imp_data["roles_detected"] >= 1
    imported_story = imp_data["story"]
    assert imported_story["source_type"] == "imported"

    # 2. Verify RAG retrieves the exact Chapter 2 passage about the Sapphire Astrolabe
    from app.services.rag_service import retrieve_relevant_chunks

    async with AsyncSessionLocal() as db:
        hits = await retrieve_relevant_chunks(
            db,
            "Where is the Sapphire Astrolabe hidden inside the Sunken Vault?",
            namespace="story_knowledge",
            story_id=imported_story["id"],
            top_k=2,
        )
        assert len(hits) >= 1
        assert "Sapphire Astrolabe" in hits[0].content

    # 3. Launch a recast playthrough on the imported book (even while draft since user is owner!)
    bots = (await client.get("/api/characters/discover")).json()
    sera = next(b for b in bots if b["name"] == "Sera Lin")
    first_role_id = imported_story["roles"][0]["id"]

    play_res = await client.post(
        "/api/chats/story",
        headers=headers,
        json={
            "story_id": imported_story["id"],
            "cast_assignments": {first_role_id: sera["id"]},
            "narrative_mode": "split_scene",
        },
    )
    assert play_res.status_code == 201
    session_id = play_res.json()["id"]

    # Send 1 turn so we have enough messages to consolidate memory
    msg_res = await client.post(
        f"/api/chats/{session_id}/messages",
        headers=headers,
        json={"content": "Let's check the Sapphire Astrolabe before the Eclipse King arrives!", "message_type": "speech"},
    )
    assert msg_res.status_code == 200

    # 4. Inspect RAG Memory Drawer, Pin a Canon Note, Consolidate & Delete
    mem_before = await client.get(f"/api/chats/{session_id}/memory", headers=headers)
    assert mem_before.status_code == 200
    assert mem_before.json()["story_chunks_count"] >= 2
    assert mem_before.json()["character_chunks_count"] >= 1

    pin = await client.post(
        f"/api/chats/{session_id}/memory",
        headers=headers,
        json={
            "title": "Secret Pact",
            "content": "Sera Lin promised to share the Starfall map only after the vault opens.",
        },
    )
    assert pin.status_code == 201
    pin_id = pin.json()["id"]

    cons = await client.post(f"/api/chats/{session_id}/memory/consolidate", headers=headers)
    assert cons.status_code == 200
    assert cons.json()["chunk_type"] == "rolling_summary"

    mem_after = await client.get(f"/api/chats/{session_id}/memory", headers=headers)
    assert len(mem_after.json()["session_memories"]) >= 2

    del_pin = await client.delete(f"/api/chats/{session_id}/memory/{pin_id}", headers=headers)
    assert del_pin.status_code == 204


async def test_publish_playthrough_reader_and_community_reactions(client: AsyncClient):
    login = await client.post(
        "/api/auth/login",
        json={"identifier": "founder_khush", "password": "supersecretpassword"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # Find an existing story playthrough from previous tests
    chats = (await client.get("/api/chats", headers=headers)).json()
    story_chat = next(c for c in chats if c["mode"] == "story_playthrough")
    sid = story_chat["id"]

    # 1. Publish playthrough with custom title & summary
    pub = await client.post(
        f"/api/chats/{sid}/publish",
        headers=headers,
        json={
            "published_title": "Sera Lin Wrecks The Starfall Vault",
            "published_summary": "What happens when a chaotic starship mechanic takes over a fantasy prophecy.",
        },
    )
    assert pub.status_code == 200
    pub_card = pub.json()
    assert pub_card["published_title"] == "Sera Lin Wrecks The Starfall Vault"
    assert len(pub_card["cast_credits"]) >= 1

    # 2. Public feed & anonymous reader view
    feed = await client.get("/api/playthroughs")
    assert feed.status_code == 200
    assert any(p["id"] == sid for p in feed.json())

    reader = await client.get(f"/api/playthroughs/{sid}")
    assert reader.status_code == 200
    reader_data = reader.json()
    assert reader_data["view_count"] == 1
    assert len(reader_data["messages"]) >= 2

    # 3. Toggle Like & Bookmark on character bot and published playthrough
    bots = (await client.get("/api/characters/discover")).json()
    bot_id = bots[0]["id"]

    like_bot = await client.post(
        "/api/community/toggle",
        headers=headers,
        json={"target_type": "character", "target_id": bot_id, "reaction_type": "like"},
    )
    assert like_bot.status_code == 200
    assert like_bot.json()["active"] is True
    assert like_bot.json()["like_count"] == 1

    bm_play = await client.post(
        "/api/community/toggle",
        headers=headers,
        json={"target_type": "playthrough", "target_id": sid, "reaction_type": "bookmark"},
    )
    assert bm_play.status_code == 200
    assert bm_play.json()["active"] is True

    mine = await client.get("/api/community/mine", headers=headers)
    assert mine.status_code == 200
    assert bot_id in mine.json()["liked_characters"]
    assert sid in mine.json()["bookmarked_playthroughs"]

    # Toggle like off -> count returns to 0
    unlike_bot = await client.post(
        "/api/community/toggle",
        headers=headers,
        json={"target_type": "character", "target_id": bot_id, "reaction_type": "like"},
    )
    assert unlike_bot.status_code == 200
    assert unlike_bot.json()["active"] is False
    assert unlike_bot.json()["like_count"] == 0


async def test_monetization_reward_pass_boost_and_plus_tier(client: AsyncClient):
    login = await client.post(
        "/api/auth/login",
        json={"identifier": "founder_khush", "password": "supersecretpassword"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # 1. Public monetization config
    cfg = await client.get("/api/monetization/config")
    assert cfg.status_code == 200
    assert cfg.json()["free_limits"]["max_recast_roles"] == 2

    # 2. Try recasting all 3 roles in The Clockwork Masquerade as a free user (0 reward credits) -> 402
    stories = (await client.get("/api/stories/discover")).json()
    masquerade = next(s for s in stories if s["title"] == "The Clockwork Masquerade")
    bots = (await client.get("/api/characters/discover")).json()
    three_assignments = {
        masquerade["roles"][0]["id"]: bots[0]["id"],
        masquerade["roles"][1]["id"]: bots[1]["id"],
        masquerade["roles"][2]["id"]: bots[2]["id"],
    }
    blocked = await client.post(
        "/api/chats/story",
        headers=headers,
        json={"story_id": masquerade["id"], "cast_assignments": three_assignments},
    )
    assert blocked.status_code == 402
    assert "REWARD_OR_PLUS_REQUIRED" in blocked.json()["detail"]

    # 3. Earn a free Reward Pass (15s opt-in unlock) -> 3-role full recast succeeds!
    reward = await client.post("/api/monetization/reward-unlock", headers=headers)
    assert reward.status_code == 200
    assert reward.json()["reward_credits"] == 1

    allowed = await client.post(
        "/api/chats/story",
        headers=headers,
        json={"story_id": masquerade["id"], "cast_assignments": three_assignments},
    )
    assert allowed.status_code == 201

    # 4. Creator Boost requires Plus or 1 Reward Pass (Option B)
    my_bots = (await client.get("/api/characters/mine", headers=headers)).json()
    public_mine = next(b for b in my_bots if b["visibility"] == "public")
    boost_blocked = await client.post(
        "/api/monetization/boost",
        headers=headers,
        json={"target_type": "character", "target_id": public_mine["id"], "hours": 24},
    )
    assert boost_blocked.status_code == 402
    assert "REWARD_OR_PLUS_REQUIRED" in boost_blocked.json()["detail"]

    # Earn 1 Reward Pass -> Boost succeeds and floats bot to top of Discover!
    reward2 = await client.post("/api/monetization/reward-unlock", headers=headers)
    assert reward2.status_code == 200
    boost = await client.post(
        "/api/monetization/boost",
        headers=headers,
        json={"target_type": "character", "target_id": public_mine["id"], "hours": 24},
    )
    assert boost.status_code == 200

    disc_after = (await client.get("/api/characters/discover")).json()
    assert disc_after[0]["id"] == public_mine["id"]
    assert disc_after[0]["is_featured"] is True

    # 5. Toggle Lunafable Plus demo plan
    plus = await client.post("/api/monetization/toggle-plus-demo", headers=headers)
    assert plus.status_code == 200
    assert plus.json()["plan_tier"] == "plus"


async def test_retry_variants_navigation_and_free_limit(client: AsyncClient):
    # Register a fresh Free user so plan_tier is strictly "free"
    reg = await client.post(
        "/api/auth/signup",
        json={
            "username": "retry_tester",
            "email": "retry@lunafable.dev",
            "password": "supersecretpassword",
            "display_name": "Retry Tester",
        },
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    bots = (await client.get("/api/characters/discover")).json()
    bot_id = bots[0]["id"]

    chat = (
        await client.post(
            "/api/chats",
            headers=headers,
            json={"character_id": bot_id, "narrative_mode": "classic_rp"},
        )
    ).json()
    sid = chat["id"]

    sent = await client.post(
        f"/api/chats/{sid}/messages",
        headers=headers,
        json={"content": "Tell me your secret.", "message_type": "classic_rp"},
    )
    assert sent.status_code == 200
    original_content = sent.json()["assistant_messages"][0]["content"]

    # Retry once -> variant_count becomes 2, active variant is index 1
    r1 = await client.post(f"/api/chats/{sid}/regenerate", headers=headers)
    assert r1.status_code == 200
    detail1 = (await client.get(f"/api/chats/{sid}", headers=headers)).json()
    assert detail1["last_turn_variant_count"] == 2
    assert detail1["last_turn_variant_index"] == 1
    turn_group_id = detail1["last_turn_group_id"]
    assert turn_group_id

    # Switch back to previous response (variant 0) -> restores exact original content
    sw = await client.patch(
        f"/api/chats/{sid}/turns/{turn_group_id}/variant",
        headers=headers,
        json={"variant_index": 0},
    )
    assert sw.status_code == 200
    sw_data = sw.json()
    assert sw_data["last_turn_variant_index"] == 0
    assert sw_data["last_turn_variant_count"] == 2
    assert sw_data["messages"][-1]["content"] == original_content

    # Exhaust remaining 19 free retries (total 20 retries = 21 variants)
    for _ in range(19):
        res = await client.post(f"/api/chats/{sid}/regenerate", headers=headers)
        assert res.status_code == 200

    # 21st retry on Free plan -> 402 Payment Required
    blocked = await client.post(f"/api/chats/{sid}/regenerate", headers=headers)
    assert blocked.status_code == 402
    assert "20 retries" in blocked.json()["detail"]

    # Upgrade to Lunafable Plus -> retry #21 succeeds!
    plus = await client.post("/api/monetization/toggle-plus-demo", headers=headers)
    assert plus.status_code == 200
    unblocked = await client.post(f"/api/chats/{sid}/regenerate", headers=headers)
    assert unblocked.status_code == 200
    final_detail = (await client.get(f"/api/chats/{sid}", headers=headers)).json()
    assert final_detail["last_turn_variant_count"] == 22


async def test_otome_tropes_choices_and_affinity(client: AsyncClient):
    # 1. Public trope starters endpoint
    tropes_res = await client.get("/api/chats/tropes")
    assert tropes_res.status_code == 200
    tropes = tropes_res.json()
    assert len(tropes) == 6
    assert any(t["id"] == "midnight_shrine" for t in tropes)

    # 2. Register user and launch a 1-click trope chat
    reg = await client.post(
        "/api/auth/signup",
        json={
            "username": "otomefan",
            "email": "otome@lunafable.ai",
            "password": "StrongPassword!2026",
            "display_name": "Otome Fan",
        },
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    bots = (await client.get("/api/characters/discover")).json()
    bot_id = bots[0]["id"]

    chat_res = await client.post(
        "/api/chats",
        json={
            "character_id": bot_id,
            "narrative_mode": "split_scene",
            "trope_id": "midnight_shrine",
        },
        headers=headers,
    )
    assert chat_res.status_code == 201
    detail = chat_res.json()
    assert detail["trope_id"] == "midnight_shrine"
    assert detail["affinity_score"] == 10
    assert detail["affinity_stage"] == "Stranger"
    assert len(detail["suggested_choices"]) == 3
    assert len(detail["character_secrets"]) == 3
    assert detail["character_secrets"][0]["unlocked"] is False

    # 3. Low-effort message earns 0 bond; premature love-bombing loses trust; thoughtful RP earns slow +1..+2
    sid = detail["id"]
    low_effort = await client.post(
        f"/api/chats/{sid}/messages",
        json={"content": "hi", "message_type": "speech"},
        headers=headers,
    )
    assert low_effort.status_code == 200
    assert low_effort.json()["affinity_delta"] == 0

    premature = await client.post(
        f"/api/chats/{sid}/messages",
        json={"content": "I love you so much, kiss me right now and marry me!", "message_type": "speech"},
        headers=headers,
    )
    assert premature.status_code == 200
    assert premature.json()["affinity_delta"] < 0
    after_drop = premature.json()["affinity_score"]

    thoughtful = await client.post(
        f"/api/chats/{sid}/messages",
        json={
            "content": "I smile gently and listen with honest respect, promising to help keep this shrine safe tonight. Why did you really stay up here alone?",
            "message_type": "speech",
        },
        headers=headers,
    )
    assert thoughtful.status_code == 200
    t_body = thoughtful.json()
    assert 1 <= t_body["affinity_delta"] <= 3
    assert t_body["affinity_score"] > after_drop
    assert len(t_body["suggested_choices"]) == 3
