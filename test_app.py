import base64, json, app as m
c = m.app.test_client()
P = ("The French Revolution began in 1789 after years of financial crisis and unfair taxes. The Third Estate paid most taxes "
     "while the clergy and nobility paid very little. Bad harvests raised bread prices and Enlightenment ideas spread. "
     "On 14 July 1789 a crowd stormed the Bastille, and the monarchy was abolished in 1792.")
good = {"rap":["a","b","c","d"],"notes":["- x","y","z"],
        "quiz":[{"question":"q","options":["1","2","3","4"],"answer":i,"explanation":"e"} for i in (0,2,3)]}
def post(**kw):
    d = {"paragraph":P,"subject":"History","language":"English"}; d.update(kw)
    return c.post("/api/generate", json=d)

# 1 validation of input
assert post(paragraph="too short").status_code == 400
assert post(subject="Maths").status_code == 400
assert post(language="French").status_code == 400
# 2 offline mode
m.API_KEY = ""
r = post(); j = r.get_json(); print("offline", r.status_code, j["source"])
assert r.status_code == 200 and len(j["rap"])==4 and len(j["notes"])==3 and len(j["quiz"])==3
assert j["quiz_meta"]["auto"] and j["quiz_meta"]["recommended"] == len(j["quiz"])
assert all(len(q["options"])==4 and q["options"][q["answer"]] for q in j["quiz"])
manual = post(quiz_count=1).get_json()
assert len(manual["quiz"]) == 1 and manual["quiz_meta"]["auto"] is False
print(json.dumps(j, indent=1)[:700])
r = post(language="Benglish")
assert r.status_code == 503 and "offline demo mode supports English only" in r.get_json()["error"]
# 2b weird input must not crash
for weird in ("word "*30, "a b c d e f g h i j k l m n o p q r s t u v w x y z", "Short one. "*15):
    assert post(paragraph=weird).status_code in (200,422), weird
print("weird input OK")
# 3 AI mode with mocked Gemini (good reply)
m.API_KEY = "fake"; m.call_gemini = lambda p, **kwargs: good
j = post().get_json()
assert j["source"]=="gemini" and j["notes"][0]=="x"
assert j["quiz_meta"]["auto"] and j["quiz_meta"]["recommended"] == len(j["quiz"])
manual = post(quiz_count=1).get_json()
assert len(manual["quiz"]) == 1 and manual["quiz_meta"]["requested"] == 1
quiz_only = c.post("/api/quiz", json={"paragraph": P, "language": "English"}).get_json()
assert quiz_only["quiz_meta"]["auto"] and quiz_only["quiz_meta"]["recommended"] == len(quiz_only["quiz"])
print("mock good + quiz count modes OK")
seen_prompts = []
m.call_gemini = lambda p, **kwargs: (seen_prompts.append(p) or good)
j = post(language="Benglish").get_json()
assert j["source"] == "gemini" and "all quiz questions, options, and explanations" in seen_prompts[0]
# 4 AI breaks format twice -> clean 502
bad = dict(good, rap=["only one"]); m.call_gemini = lambda p: bad
r = post(); assert r.status_code==502 and "error" in r.get_json(); print("mock bad -> 502 OK")
# 5 prompt contains subject/language/paragraph
p = m.build_prompt(P,"Biology","Bengali"); assert "Bengali script" in p and "Biology" in p and "Bastille" in p
benglish_prompt = m.build_prompt(P,"History","Benglish")
assert "all quiz questions, options, and explanations" in benglish_prompt
assert "all the other learner-facing content in Benglish" in benglish_prompt
# 5a source-grounded animation uses concept cards rather than invented chart trends
m._ANIMATE_CACHE.clear()
m.API_KEY = ""
offline_anim = c.post("/api/animate", json={
    "paragraph": P, "subject": "History", "topic": "Revolution",
    "subtopics": ["Taxation", "The Bastille"], "language": "English"
}).get_json()
assert offline_anim["chart"]["type"] == "concept"
assert all(point["value"] == 50 for point in offline_anim["chart"]["points"])
assert all(edge["label"] != "leads to" for edge in offline_anim["concept_graph"]["edges"])

animate_raw = {
    "title": "Revolution Concepts",
    "nodes": [{"id": f"n{i}", "label": f"Concept {i}", "role": "core" if i == 0 else "step"} for i in range(4)],
    "edges": [{"from": f"n{i}", "to": f"n{i+1}", "label": "related"} for i in range(3)],
    "chart_type": "curve", "chart_title": "Unsupported Trend", "x_label": "Time", "y_label": "Impact",
    "points": [{"label": f"Stage {i}", "value": 20 + i * 10, "note": "Passage concept"} for i in range(4)],
    "scenes": [{
        "step": i + 1, "heading": f"Scene {i+1}", "narration": "A source-grounded explanation.",
        "highlight_node": f"n{i}", "highlight_point": i, "callout": f"Concept {i}"
    } for i in range(4)],
}
animate_prompts = []
m.API_KEY = "fake"
m.call_gemini = lambda prompt, **kwargs: (animate_prompts.append(prompt) or animate_raw)
ai_anim = c.post("/api/animate", json={
    "paragraph": P, "subject": "History", "topic": "Revolution", "language": "English"
}).get_json()
assert ai_anim["chart"]["type"] == "concept"
assert all(point["value"] == 50 for point in ai_anim["chart"]["points"])
assert "Never depict or request real people" in animate_prompts[0]
c.post("/api/animate", json={
    "paragraph": P, "subject": "History", "topic": "Taxation", "language": "English"
})
assert len(animate_prompts) == 2
# 5b language and register rewrite
m.API_KEY = ""
r = c.post("/api/rewrite", json={"text": "Good morning.", "language": "Hindi", "style": "polite"})
assert r.status_code == 503 and "Gemini API key" in r.get_json()["error"]
m.API_KEY = "fake"
m.call_gemini = lambda prompt, **kwargs: {"text": "कृपया फ़ाइल भेजें।"}
r = c.post("/api/rewrite", json={"text": "Please send the file.", "language": "Hindi", "style": "polite"})
assert r.status_code == 200 and r.get_json()["text"] == "कृपया फ़ाइल भेजें।"
assert r.get_json()["language"] == "Hindi" and r.get_json()["style"] == "polite"
assert c.post("/api/rewrite", json={"text": "Hi", "language": "French"}).status_code == 400
assert c.post("/api/rewrite", json={"text": "x" * (m.MAX_REWRITE_CHARS + 1)}).status_code == 400
m.call_gemini = m._REAL_CALL_GEMINI
# 5c Gemini TTS returns styled audio and identifies its provider
m._TTS_CACHE.clear()
speech_request = {}
speech_bytes = b"RIFF-test-audio"
class FakeSpeechResponse:
    def raise_for_status(self): pass
    def json(self):
        return {"steps": [{"type": "model_output", "content": [{
            "type": "audio", "data": base64.b64encode(speech_bytes).decode("ascii")
        }]}]}
original_post = m.requests.post
def fake_speech_post(url, **kwargs):
    speech_request["url"] = url
    speech_request["body"] = kwargs["json"]
    return FakeSpeechResponse()
m.requests.post = fake_speech_post
try:
    r = c.post("/api/tts", json={"text": "Learn with joy!", "lang": "en"})
finally:
    m.requests.post = original_post
assert r.status_code == 200 and r.data == speech_bytes and r.mimetype == "audio/wav"
assert r.headers["X-Voice-Provider"] == "gemini"
assert speech_request["url"].endswith("/v1beta/interactions")
assert "human-sounding spoken-word rap" in speech_request["body"]["input"][0]["content"][0]["annotations"][0]["style"]
# 6 key never in HTML/JS served
m.API_KEY = "SECRET123"
for path in ("/", "/static/app.js"):
    assert b"SECRET123" not in c.get(path).data
print("ALL TESTS PASS")
