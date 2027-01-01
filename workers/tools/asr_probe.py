"""Временная проба распознавания речи в круглешках. Номера в вывод не попадают."""
import re, subprocess, sys, time, urllib.request as u
M = sys.argv[1]
POSTS = ["amir_avto_savdo1/21576", "amir_avto_savdo1/21581", "amir_avto_savdo1/21583", "avtobozor_chirciq/260", "milliy_avto_savdo/1385", "insofavtosavdo/1315"]
NUM = r"(?:\d[\d\s.,\-]*|nol|bir|ikki|uch|to.?rt|besh|olti|yetti|sakkiz|to.?qqiz|o.?n|yigirma|o.?ttiz|qirq|ellik|oltmish|yetmish|sakson|to.?qson|yuz|ming)\w{0,4}"
mask = lambda s: re.sub(r"(?:\+?\d[\s\-.,]*){7,}", " [номер] ", re.sub(rf"(?:\b{NUM}[\s,.\-]*){{6,}}", " [номер] ", s, flags=re.I))
def get(url): return u.urlopen(u.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40).read()
t = time.time()
CT = M.endswith("ct2")
if "/" in M and not CT:
    subprocess.run(["ct2-transformers-converter", "--model", M, "--output_dir", "m", "--quantization", "int8", "--copy_files", "preprocessor_config.json", "--force"], check=True)
from faster_whisper import WhisperModel
from huggingface_hub import model_info
if "/" in M: i = model_info(M); print("лицензия", i.card_data and i.card_data.get("license"), i.downloads, i.sha)
w = WhisperModel("m" if "/" in M and not CT else M, device="cpu", compute_type="int8", cpu_threads=4)
print("модель готова", round(time.time() - t))
for p in POSTS:
    h = get(f"https://t.me/{p}?embed=1&mode=tme").decode()
    v = re.search(r'<video[^>]*src="([^"]+)"', h)
    if not v: print(p, "нет видео", len(h)); continue
    b = get(v[1].replace("&amp;", "&")); open("v.mp4", "wb").write(b)
    t = time.time(); s, inf = w.transcribe("v.mp4", language="uz", beam_size=5, vad_filter=True, condition_on_previous_text=False)
    tx = " ".join(x.text.strip() for x in s)
    print(f"\n== {p} {len(b)//1024} КБ, {inf.duration:.0f} с, расшифровка {time.time()-t:.0f} с\n{mask(tx)}", flush=True)
