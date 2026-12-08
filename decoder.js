/*
  Model Name Decoder: parsing, matching and hardware-fit logic.
  Runs entirely in the browser. Works in Node too, for testing.
  Every result part carries a "source" so the page can show where it came from:
    "name"  = read from the model name itself
    "data"  = from the saved model list (llmfit, MIT License)
    "est"   = a rough estimate calculated here
*/
(function (root) {
  "use strict";

  // ---------- Model families (maker and a one-line description) ----------
  // Order matters: more specific names come before general ones.
  var FAMILIES = [
    [/^codellama/, "Code Llama", "Meta", "Meta's Llama, tuned for programming."],
    [/^tinyllama/, "TinyLlama", "the TinyLlama community project", "A very small Llama-style model."],
    [/^llava/, "LLaVA", "an academic research project", "A model that can look at images and talk about them."],
    [/^(meta-)?llama/, "Llama", "Meta", "Meta's open model family."],
    [/^(codegemma|medgemma|paligemma|embeddinggemma|shieldgemma|gemma)/, "Gemma", "Google", "Google's open model family."],
    [/^qwq/, "QwQ", "Alibaba (Qwen team)", "Alibaba's reasoning model."],
    [/^qwen/, "Qwen", "Alibaba (Qwen team)", "Alibaba's open model family."],
    [/^deepseek/, "DeepSeek", "DeepSeek, a Chinese AI company", "DeepSeek's open model family."],
    [/^(mixtral|ministral|magistral|devstral|codestral|pixtral|voxtral|mistral)/, "Mistral", "Mistral AI, a French company", "Mistral AI's model family."],
    [/^phi/, "Phi", "Microsoft", "Microsoft's small-model family."],
    [/^gpt-?oss/, "gpt-oss", "OpenAI", "OpenAI's open-weight models."],
    [/^gpt-?2/, "GPT-2", "OpenAI", "An early (2019) OpenAI model, mostly of historical interest."],
    [/^whisper/, "Whisper", "OpenAI", "Speech-to-text: turns audio into written text."],
    [/^granite/, "Granite", "IBM", "IBM's open model family."],
    [/^(command-?r|c4ai)/, "Command R", "Cohere", "Cohere's models, aimed at business use."],
    [/^aya/, "Aya", "Cohere", "Cohere's multilingual models."],
    [/^(olmo|molmo|tulu|olmocr)/, "OLMo family", "Ai2 (Allen Institute for AI)", "Fully open models from a nonprofit research institute."],
    [/^(smollm|smolvlm)/, "SmolLM", "Hugging Face", "Hugging Face's very small models."],
    [/^falcon/, "Falcon", "TII (Technology Innovation Institute)", "Falcon open models."],
    [/^(nemotron|llama-nemotron|parakeet|canary)/, "NVIDIA models", "NVIDIA", "NVIDIA's open models."],
    [/^(glm|chatglm)/, "GLM", "Zhipu AI (Z.ai)", "Zhipu AI's open model family."],
    [/^kimi/, "Kimi", "Moonshot AI", "Moonshot AI's models."],
    [/^minimax/, "MiniMax", "MiniMax", "MiniMax's models."],
    [/^exaone/, "EXAONE", "LG AI Research", "LG's open model family."],
    [/^(internlm|internvl)/, "InternLM", "Shanghai AI Laboratory", "Shanghai AI Lab's open models."],
    [/^yi[-_]/, "Yi", "01.AI", "01.AI's open models."],
    [/^ernie/, "ERNIE", "Baidu", "Baidu's model family."],
    [/^hunyuan/, "Hunyuan", "Tencent", "Tencent's model family."],
    [/^lfm/, "LFM", "Liquid AI", "Liquid AI's efficient small models."],
    [/^starcoder/, "StarCoder", "the BigCode project", "Open models for programming."],
    [/^hermes/, "Hermes", "Nous Research", "A community fine-tune of another maker's model."],
    [/^dolphin/, "Dolphin", "Cognitive Computations (community)", "A community fine-tune of another maker's model."],
    [/^cogito/, "Cogito", "Deep Cogito", "Deep Cogito's models."],
    [/^kokoro/, "Kokoro", "an open-source community project", "Text-to-speech: reads text aloud."],
    [/^bge/, "BGE", "BAAI (Beijing Academy of Artificial Intelligence)", "Embedding models used for search, not chat."],
    [/^nomic-embed/, "Nomic Embed", "Nomic", "Embedding models used for search, not chat."],
    [/^mxbai/, "mxbai", "Mixedbread", "Embedding models used for search, not chat."],
    [/^jina/, "Jina", "Jina AI", "Embedding and search models."],
    [/^(multilingual-)?e5/, "E5", "Microsoft", "Embedding models used for search, not chat."],
    [/^(all-)?minilm/, "MiniLM", "the sentence-transformers project", "Small embedding models used for search, not chat."],
    [/^stablelm/, "StableLM", "Stability AI", "Stability AI's language models."],
    [/^moondream/, "Moondream", "the Moondream project", "A tiny model that can look at images."],
    [/^seed-oss/, "Seed-OSS", "ByteDance", "ByteDance's open models."],
    [/^minicpm/, "MiniCPM", "OpenBMB", "Small, efficient open models."],
    [/^pythia/, "Pythia", "EleutherAI", "Research models built to study how AI learns. Not meant for chat."],
    [/^mimo/, "MiMo", "Xiaomi", "Xiaomi's open models."],
    [/^solar/, "Solar", "Upstage", "Upstage's open models."],
    [/^florence/, "Florence", "Microsoft", "Image understanding models (captions, reading text in images)."],
    [/^bloom/, "BLOOM", "the BigScience project", "An early open multilingual model."],
    [/^opt-/, "OPT", "Meta", "An early Meta research model, mostly of historical interest."],
    [/^ling-/, "Ling", "inclusionAI (Ant Group)", "inclusionAI's open models."],
    [/^eurollm/, "EuroLLM", "the EuroLLM project", "Open models focused on European languages."],
    [/^clip/, "CLIP", "OpenAI", "Matches pictures with text descriptions. Not a chatbot."]
  ];

  // ---------- Compression (quantization) levels ----------
  // Approximate bits per weight for llama.cpp GGUF levels. These are rounded
  // estimates used only to size downloads and memory; actual files vary.
  var GGUF_BPW = {
    "F32": 32, "F16": 16, "BF16": 16, "Q8_0": 8.5, "Q8_K": 8.5, "Q6_K": 6.6,
    "Q5_K_M": 5.7, "Q5_K_S": 5.5, "Q5_K_L": 5.9, "Q5_0": 5.5, "Q5_1": 6.0,
    "Q4_K_M": 4.9, "Q4_K_S": 4.6, "Q4_K_L": 5.0, "Q4_0": 4.55, "Q4_1": 5.0,
    "IQ4_XS": 4.25, "IQ4_NL": 4.5, "Q3_K_L": 4.3, "Q3_K_M": 3.9, "Q3_K_S": 3.5,
    "IQ3_M": 3.7, "IQ3_S": 3.45, "IQ3_XS": 3.3, "IQ3_XXS": 3.1, "Q2_K": 3.0,
    "Q2_K_L": 3.2, "Q2_K_S": 2.9, "IQ2_M": 2.7, "IQ2_S": 2.5, "IQ2_XS": 2.3,
    "IQ2_XXS": 2.1, "IQ1_M": 1.75, "IQ1_S": 1.6,
    "Q2_K_XL": 3.3, "Q3_K_XL": 4.4, "Q4_K_XL": 5.1, "Q5_K_XL": 6.0, "Q6_K_XL": 7.0, "Q8_K_XL": 9.0
  };

  function quantLevelText(bits) {
    if (bits >= 15) return "Full size, original quality. The biggest download.";
    if (bits >= 8) return "Near-original quality at about half the full size.";
    if (bits >= 5.4) return "High quality, a larger download than 4-bit.";
    if (bits >= 4.2) return "The usual sweet spot between size and quality.";
    if (bits >= 3.3) return "Smaller, with some loss of quality.";
    return "Very compressed. Quality drops noticeably; use only if nothing bigger fits.";
  }

  // ---------- Word dictionary for the rest of the name ----------
  var WORDS = {
    instruct: ["Instruct", "Tuned to follow instructions and chat. Usually the version you want.", "instruct"],
    inst: ["Instruct", "Tuned to follow instructions and chat.", "instruct"],
    it: ["it (instruction-tuned)", "The chat-ready version. Google and a few others use \"it\" instead of \"instruct\".", "instruct"],
    chat: ["Chat", "Tuned for conversation.", "instruct"],
    base: ["Base", "The raw model before chat training. It continues text instead of answering questions; mostly for developers.", "instruct"],
    pt: ["pt (pretrained)", "The raw model before chat training; mostly for developers.", "instruct"],
    thinking: ["Thinking", "Works through problems step by step before answering. Better at logic, but slower.", "thinking"],
    think: ["Thinking", "Works through problems step by step before answering.", "thinking"],
    reasoning: ["Reasoning", "Works through problems step by step before answering.", "thinking"],
    r1: ["R1", "DeepSeek's reasoning line: thinks step by step before answering.", "thinking"],
    distill: ["Distill", "A smaller model trained to imitate a bigger one.", null],
    coder: ["Coder", "Specialized for writing and explaining computer code.", null],
    code: ["Code", "Specialized for computer code.", null],
    math: ["Math", "Specialized for math problems.", null],
    vl: ["VL (vision-language)", "Can look at images as well as read text.", null],
    vision: ["Vision", "Can look at images as well as read text.", null],
    omni: ["Omni", "Handles several kinds of input, such as text, images and audio.", null],
    multimodal: ["Multimodal", "Handles more than text, usually images too.", null],
    ocr: ["OCR", "Reads text from images and scanned documents.", null],
    asr: ["ASR", "Speech-to-text: turns audio into written text. Not a chatbot.", null],
    tts: ["TTS", "Text-to-speech: reads text aloud. Not a chatbot.", null],
    audio: ["Audio", "Works with sound.", null],
    embed: ["Embedding", "Turns text into numbers for search tools. Not a chatbot.", "embed"],
    embedding: ["Embedding", "Turns text into numbers for search tools. Not a chatbot.", "embed"],
    rerank: ["Reranker", "Sorts search results by relevance. Not a chatbot.", null],
    reranker: ["Reranker", "Sorts search results by relevance. Not a chatbot.", null],
    guard: ["Guard", "A safety filter that checks text. Not a general chatbot.", null],
    shield: ["Shield", "A safety filter that checks text. Not a general chatbot.", null],
    abliterated: ["Abliterated", "A third party removed its safety training. It will answer things the original refuses. Not suitable for public-facing use.", null],
    uncensored: ["Uncensored", "Safety training removed or weakened by a third party. Not suitable for public-facing use.", null],
    preview: ["Preview", "An early release that may change.", null],
    exp: ["Experimental", "An early, experimental release.", null],
    experimental: ["Experimental", "An early, experimental release.", null],
    hf: ["hf", "Converted to work with Hugging Face's software.", null],
    moe: ["MoE", "Mixture of experts: only part of the model works on each word.", "moe"],
    tools: ["Tools", "Can ask the app it runs in to use outside tools, like a search or a calculator.", "tools"],
    qat: ["QAT", "Quantization-aware training: trained to stay accurate after compression.", "quant"],
    dwq: ["DWQ", "An MLX compression method meant to keep quality closer to the original.", "quant"],
    mtp: ["MTP", "Multi-token prediction, a feature meant to speed up responses.", null],
    latest: ["latest", "Ollama's default version. The name doesn't say which size you get; check the model's Tags page.", null],
    cloud: ["Cloud", "Runs on Ollama's online servers instead of your computer, so what you type is sent to them.", "local"],
    gguf: ["GGUF", "A file format for running models on ordinary computers. Works with Ollama, LM Studio and llama.cpp.", "format"],
    mlx: ["MLX", "Apple's format. Runs only on Apple Silicon Macs (M1 or newer).", "format"],
    awq: ["AWQ", "A compressed format for NVIDIA graphics cards, mostly used on servers.", "format"],
    gptq: ["GPTQ", "A compressed format for NVIDIA graphics cards, mostly used on servers.", "format"],
    exl2: ["EXL2", "A compressed format for NVIDIA cards, used with the ExLlama tool.", "format"],
    exl3: ["EXL3", "A compressed format for NVIDIA cards, used with the ExLlama tool.", "format"],
    autoround: ["AutoRound", "A compression method aimed at GPU servers.", "format"],
    bnb: ["bnb (bitsandbytes)", "A compression method for Python tools on NVIDIA cards, not for Ollama.", "format"],
    onnx: ["ONNX", "A general format for developers' apps, not for Ollama or LM Studio.", "format"],
    safetensors: ["Safetensors", "The original full-size files, meant for developers.", "format"],
    fp8: ["FP8", "8-bit numbers, mostly for newer NVIDIA graphics cards.", "quant"],
    nvfp4: ["NVFP4", "NVIDIA's 4-bit format for its newest graphics cards.", "quant"],
    mxfp4: ["MXFP4", "A 4-bit format. gpt-oss ships this way.", "quant"],
    int4: ["INT4", "Compressed to 4-bit whole numbers.", "quant"],
    int8: ["INT8", "Compressed to 8-bit whole numbers.", "quant"],
    w4a16: ["W4A16", "4-bit weights for GPU servers.", "quant"],
    unsloth: ["unsloth", "Name of the group that converted this copy.", null],
    dynamic: ["Dynamic", "Uses different compression levels for different parts of the model.", "quant"],
    sft: ["SFT", "Supervised fine-tuning: extra training on example conversations.", null],
    ft: ["FT", "Fine-tuned: given extra training for a particular job.", null],
    dpo: ["DPO", "A training step that teaches the model which answers people prefer.", null],
    deduped: ["Deduped", "Trained on data with duplicates removed. A research detail.", null],
    en: ["en", "English only.", null],
    dev: ["Dev", "A development version that may change.", null]
  };
  var TIERS = ["mini", "small", "medium", "large", "nano", "tiny", "micro", "flash", "lite", "pro", "max", "plus", "turbo", "ultra", "air", "next"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // Known Hugging Face groups that convert models rather than make them.
  var CONVERTERS = {
    "mlx-community": "a community group that converts models to Apple's MLX format",
    "unsloth": "Unsloth, a company that makes compressed copies of popular models",
    "bartowski": "an individual who makes compressed GGUF copies",
    "mradermacher": "an individual who makes compressed GGUF copies",
    "thebloke": "an individual who made compressed copies (older uploads)",
    "lmstudio-community": "LM Studio's community uploads of compressed copies",
    "ggml-org": "the llama.cpp project's official GGUF copies",
    "redhatai": "Red Hat's compressed copies for GPU servers",
    "huihui-ai": "an individual who publishes modified (often abliterated) copies"
  };

  // Official maker accounts on Hugging Face.
  var ORIGINALS = {
    "google": "Google", "meta-llama": "Meta", "facebook": "Meta", "qwen": "Alibaba's Qwen team",
    "mistralai": "Mistral AI", "microsoft": "Microsoft", "deepseek-ai": "DeepSeek", "openai": "OpenAI",
    "ibm-granite": "IBM", "allenai": "Ai2", "huggingfacetb": "Hugging Face", "nvidia": "NVIDIA",
    "zai-org": "Zhipu AI (Z.ai)", "moonshotai": "Moonshot AI", "lgai-exaone": "LG AI Research",
    "tiiuae": "TII", "coherelabs": "Cohere", "cohereforai": "Cohere", "liquidai": "Liquid AI",
    "baai": "BAAI", "nousresearch": "Nous Research", "internlm": "Shanghai AI Laboratory",
    "01-ai": "01.AI", "baidu": "Baidu", "tencent": "Tencent", "bigcode": "the BigCode project"
  };

  // ---------- Helpers ----------
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function fmtCount(n) {
    if (!n) return "";
    if (n >= 1e12) return (n / 1e12).toFixed(n >= 1e13 ? 0 : 1) + " trillion";
    if (n >= 1e9) return trim1(n / 1e9) + " billion";
    if (n >= 1e6) return Math.round(n / 1e6) + " million";
    return n.toLocaleString("en-US");
  }
  function trim1(x) { var r = x >= 100 ? Math.round(x) : Math.round(x * 10) / 10; return String(r); }
  function gb(x) { return x < 1 ? (Math.round(x * 10) / 10).toFixed(1) : String(Math.round(x * 10) / 10); }

  // ---------- Input cleanup ----------
  function cleanInput(raw) {
    var s = String(raw || "").trim().replace(/^["'`]+|["'`]+$/g, "");
    s = s.replace(/^(ollama\s+(run|pull)\s+)/i, "");
    var out = { source: "name", owner: "", model: "", tag: "", file: "", original: s };
    var m;
    if ((m = s.match(/^(?:https?:\/\/)?(?:www\.)?ollama\.com\/(?:library\/)?([^\s?#]+)/i))) {
      s = m[1].replace(/\/tags$/, "");
      out.source = "ollama";
      if (!/^[^/]+\/[^/]+/.test(s)) s = s; // official library model
    } else if ((m = s.match(/^(?:https?:\/\/)?(?:www\.)?(?:huggingface\.co|hf\.co)\/([^/\s]+)\/([^/\s?#:]+)(?::([^\s/]+))?(?:\/(?:blob|resolve|tree)\/[^/]+\/?([^\s?#]*))?/i))) {
      out.source = m[3] ? "ollama-hf" : "hf";
      out.owner = m[1]; out.model = m[2];
      if (m[3]) out.tag = m[3];
      if (m[4]) out.file = m[4].split("/").pop();
      return finishClean(out);
    }
    if (/\.gguf$/i.test(s)) {
      var parts = s.split("/");
      out.file = parts.pop();
      if (parts.length >= 2) { out.owner = parts[parts.length - 2]; out.model = parts[parts.length - 1]; out.source = "hf"; }
      else out.source = "file";
      return finishClean(out);
    }
    if (s.indexOf(":") > -1) {
      var t = s.split(":");
      out.tag = t.slice(1).join(":");
      var nm = t[0].split("/");
      if (nm.length > 1) { out.owner = nm[0]; out.model = nm.slice(1).join("/"); } else out.model = nm[0];
      out.source = "ollama";
      return finishClean(out);
    }
    if (s.indexOf("/") > -1) {
      var p = s.split("/");
      out.owner = p[0]; out.model = p.slice(1).join("/");
      if (out.source !== "ollama") out.source = "hf";
      return finishClean(out);
    }
    out.model = s;
    return finishClean(out);
  }
  function finishClean(o) { o.model = o.model.replace(/\/+$/, ""); return o; }

  // ---------- The main decoder ----------
  function decode(raw, index) {
    var c = cleanInput(raw);
    var res = {
      input: c.original, kind: c.source, owner: c.owner, model: c.model, tag: c.tag, file: c.file,
      parts: [], notes: [], family: null, size: null, active: null, experts: null,
      quant: null, bits: null, format: null, purpose: [], unknown: [], match: null, warnings: []
    };
    if (!c.model && !c.file) return res;

    var text = [c.model, c.tag, c.file.replace(/\.gguf$/i, "")].filter(Boolean).join("-");
    var lower = text.toLowerCase();

    // Publisher
    if (c.owner) {
      var conv = CONVERTERS[c.owner.toLowerCase()];
      var orig = ORIGINALS[c.owner.toLowerCase()];
      res.parts.push({ label: c.owner + "/", text: conv ? "Uploaded by " + conv + ". Not the original maker." : orig ? "The official account of " + orig + ", the original maker." : "The account that uploaded this copy. It may or may not be the original maker.", src: "name", pos: -1 });
      if (c.owner.toLowerCase() === "mlx-community") res.format = "mlx";
    }

    // Family and version
    var baseLower = (c.model || c.file.replace(/\.gguf$/i, "")).toLowerCase();
    var fam = findFamily(baseLower);
    if (!fam) {
      var ws = baseLower.split(/[-_.\s]/);
      for (var wi = 1; wi < ws.length && !fam; wi++) {
        fam = findFamily(ws.slice(wi).join("-"));
        if (fam) { fam.token = ws[wi] + (fam.version && ws[wi].indexOf(fam.version) < 0 ? "-" + fam.version : ""); fam.later = true; }
      }
    }
    if (fam) {
      res.family = fam;
      res.parts.push({ label: fam.token, text: (fam.later ? "Belongs to " : "") + fam.name + (fam.version ? " version " + fam.version : "") + ", made by " + fam.maker + ". " + fam.blurb, src: "name", gl: /mbedding/.test(fam.blurb) ? "embed" : undefined });
      var other = findFamilyInside(baseLower, fam);
      if (other) res.parts.push({ label: other.token, text: "Built on " + other.name + " (" + other.maker + ").", src: "name" });
    }

    // Compression level
    var work = "-" + text + "-";
    var q = work.match(/[-_:.](UD-)?(I?Q[1-8](?:_K)?(?:_[01])?(?:_(?:XXS|XS|NL|S|M|L|XL))?)(?=[-_:.])/i);
    if (q) {
      var qname = q[2].toUpperCase();
      var bits = GGUF_BPW[qname];
      if (!bits) { var lvl = parseInt(qname.replace(/^I?Q/, ""), 10); bits = lvl + 0.6; }
      res.quant = qname; res.bits = bits; if (!res.format) res.format = "gguf";
      var qt = qname + ": compressed to about " + bits + " bits per number (the original uses 16). " + quantLevelText(bits);
      if (/^IQ/.test(qname)) qt += " The \"IQ\" prefix is a newer method that keeps more quality at small sizes.";
      if (/_(S|M|L|XL|XS|XXS)$/.test(qname)) qt += " The last letters are a size step within that level: S is smaller, M medium, L or XL slightly larger and better.";
      res.parts.push({ label: q[0].replace(/^[-_:.]/, ""), text: qt, src: "name", gl: "quant" });
      if (q[1]) res.parts.push({ label: "UD", text: "Unsloth Dynamic: mixes compression levels inside the model to keep quality.", src: "name", gl: "quant" });
      work = work.replace(q[0], "-");
    }
    var fp = work.match(/[-_:.](bf16|fp16|f16|fp32|f32)(?=[-_:.])/i);
    if (fp && !res.quant) {
      var b = /32/.test(fp[1]) ? 32 : 16;
      res.quant = fp[1].toUpperCase(); res.bits = b;
      res.parts.push({ label: fp[1], text: b + "-bit numbers: full size, original quality, the biggest download.", src: "name", gl: "quant" });
      work = work.replace(fp[0], "-");
    }
    var mb = work.match(/[-_:.](\d)[-_ ]?bits?(?=[-_:.])/i);
    if (mb) {
      var n = parseInt(mb[1], 10);
      if (!res.quant) { res.quant = n + "-bit"; res.bits = n + 0.5; }
      res.parts.push({ label: mb[0].replace(/^[-_:.]/, ""), text: "Compressed to " + n + "-bit numbers (the original uses 16). " + quantLevelText(n + 0.5), src: "name", gl: "quant" });
      work = work.replace(mb[0], "-");
    }

    // Sizes
    var moe = work.match(/[-_:.](\d+)x(\d+(?:\.\d+)?)b(?=[-_:.])/i);
    if (moe) {
      res.experts = { count: +moe[1], each: +moe[2] };
      res.parts.push({ label: moe[0].replace(/^[-_:.]/, ""), text: moe[1] + " experts of about " + moe[2] + " billion parameters each. Only some work on each word, so the real total is less than " + moe[1] + " × " + moe[2] + ".", src: "name", gl: "moe" });
      work = work.replace(moe[0], "-");
    }
    var act = work.match(/[-_:.]a(\d+(?:\.\d+)?)b(?=[-_:.])/i);
    if (act) {
      res.active = parseFloat(act[1]) * 1e9;
      res.parts.push({ label: act[0].replace(/^[-_:.]/, ""), text: "About " + act[1] + " billion parameters active at a time (mixture of experts). It runs faster than its total size suggests, but still needs memory for the whole thing.", src: "name", gl: "moe" });
      work = work.replace(act[0], "-");
    }
    var eff = work.match(/[-_:.]e(\d+(?:\.\d+)?)b(?=[-_:.])/i);
    if (eff) {
      res.parts.push({ label: eff[0].replace(/^[-_:.]/, ""), text: "\"Effective\" size of about " + eff[1] + " billion parameters: designed to run like a model that size on phones and laptops.", src: "name", gl: "params" });
      if (!res.size) res.size = parseFloat(eff[1]) * 1e9;
      work = work.replace(eff[0], "-");
    }
    var sz = work.match(/[-_:.](\d+(?:\.\d+)?)([bm])(?=[-_:.])/i);
    if (sz && !(sz[2].toLowerCase() === "m" && parseFloat(sz[1]) < 10)) {
      var val = parseFloat(sz[1]) * (sz[2].toLowerCase() === "b" ? 1e9 : 1e6);
      res.size = val;
      res.parts.push({ label: sz[0].replace(/^[-_:.]/, ""), text: fmtCount(val) + " parameters. " + sizeText(val), src: "name", gl: "params" });
      work = work.replace(sz[0], "-");
    }

    // Remaining words
    var famTokenNorm = fam ? norm(fam.token) : "";
    var tokens = [];
    work.split(/[-_:\s]+/).filter(Boolean).forEach(function (t) {
      if (/^v?\d+(\.\d+)+$/i.test(t)) tokens.push(t); else t.split('.').forEach(function (u) { if (u) tokens.push(u); });
    });
    var seen = {};
    tokens.forEach(function (tok) {
      var t = tok.toLowerCase();
      if (seen[t]) return; seen[t] = true;
      if (fam && (norm(t) === famTokenNorm || fam.token.toLowerCase().split(/[-_.\s]/).indexOf(t) > -1 || famTokenNorm.indexOf(norm(t)) === 0)) return;
      if (fam && fam.version && (t === fam.version || t === "v" + fam.version || fam.version.split(".").indexOf(t) > -1)) return;
      if (c.owner && t === c.owner.toLowerCase()) return;
      if (fam && fam.insideToken && fam.insideToken.toLowerCase().indexOf(t) > -1) return;
      var w = WORDS[t];
      if (w) {
        if (w[2] === "format") res.format = res.format || t;
        if (t === "bnb") res.format = "bnb";
        if (w[2] === "instruct" || w[2] === "thinking" || /^(coder|code|math|vl|vision|omni|ocr|asr|tts|embed|embedding|rerank|reranker|guard)$/.test(t)) res.purpose.push(t);
        if (t === "abliterated" || t === "uncensored") res.warnings.push(w[1]);
        res.parts.push({ label: tok, text: w[1], src: "name", gl: w[2] && w[2] !== "instruct" && w[2] !== "thinking" ? w[2] : (w[2] || null) });
        return;
      }
      if (TIERS.indexOf(t) > -1) { res.parts.push({ label: tok, text: "A size or tier name chosen by the maker. Not a standard measurement.", src: "name" }); return; }
      var ctx = t.match(/^(\d+)k$/);
      if (ctx) { res.parts.push({ label: tok, text: "Context window of about " + (+ctx[1]).toLocaleString("en-US") + ",000 tokens.", src: "name", gl: "context" }); return; }
      var dt = dateToken(t);
      if (dt) { res.parts.push({ label: tok, text: "Probably a release date: " + dt + ". Newer dates usually mean an improved version.", src: "name" }); return; }
      var ver = t.match(/^v(\d+(?:\.\d+)*)$/) || (/^\d$/.test(t) ? [t, t] : null);
      if (ver) { res.parts.push({ label: tok, text: "Version " + ver[1] + ".", src: "name" }); return; }
      if (/^\d+(\.\d+)?$/.test(t)) { res.parts.push({ label: tok, text: "A version number.", src: "name" }); return; }
      if (fam) return; // words that are part of the family's own name
      res.unknown.push(tok);
    });

    if (!fam && (c.model || c.file)) {
      var first = (c.model || c.file).split(/[-_:.\s]/)[0];
      res.notes.push("\"" + first + "\" isn't in this tool's list of model families yet, so the maker can't be shown from the name.");
    }

    // Format decisions
    if (!res.format) {
      if (c.source === "ollama" || c.source === "ollama-hf") res.format = "ollama";
      else if (c.source === "hf") res.format = "original";
    }
    if ((c.source === "ollama" || c.source === "name") && !res.size && !res.experts && !(res.family && /embed/i.test(c.model))) {
      res.notes.push("This name doesn't include a size. In Ollama, a name without a size gets the default version; the model's Tags page on ollama.com lists which size that is.");
    }

    // Put the explanations in the same order as the name
    var lowerAll = (c.owner ? c.owner.toLowerCase() + "/" : "") + text.toLowerCase();
    res.parts.forEach(function (p, i) {
      if (p.pos === undefined) {
        // Find the label as a whole piece of the name, so "it" doesn't match inside "community"
        var lab = p.label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        var m = new RegExp("(^|[-_:./])(" + lab + ")(?=$|[-_:./])").exec(lowerAll);
        var at = m ? m.index + m[1].length : lowerAll.indexOf(p.label.toLowerCase());
        p.pos = at < 0 ? 9999 + i : at + (p.label === "UD" ? 0.5 : 0);
      }
    });
    res.parts.sort(function (a, b) { return a.pos - b.pos; });
    res.parts.forEach(function (p) {
      var key = p.label.toLowerCase();
      p.cat = p.pos === -1 ? "Uploader"
        : fam && p.label === fam.token ? "Family"
        : /^Built on/.test(p.text) ? "Built on"
        : p.gl === "params" || p.gl === "moe" && /^\d|^About|experts/.test(p.text) ? "Size"
        : p.gl === "quant" ? "Compression"
        : p.gl === "format" ? "Format"
        : p.gl === "context" ? "Context"
        : /^(Version|Probably a release date|A version number)/.test(p.text) ? "Version"
        : /^A size or tier/.test(p.text) ? "Tier"
        : key === "latest" || key === "cloud" ? "Ollama tag"
        : WORDS[key] ? "Purpose"
        : "Other";
    });
    if (c.source === "ollama" && !res.quant) {
      res.notes.push("No compression level is named. Many Ollama models default to Q4_K_M (4-bit), but check the Tags page to be sure.");
    }

    // Match against saved data
    if (index) res.match = index.find(res, c);
    return res;
  }

  function sizeText(v) {
    if (v < 2e9) return "Very small. Runs on almost anything, but knows less.";
    if (v < 9e9) return "Small to mid-size. Runs on most recent laptops.";
    if (v < 20e9) return "Mid-size. Wants a good graphics card or a Mac with plenty of memory.";
    if (v < 50e9) return "Large. Needs a strong graphics card or a high-memory Mac.";
    if (v < 150e9) return "Very large. Workstation territory.";
    return "Huge. Beyond ordinary computers; usually run on servers.";
  }

  function dateToken(t) {
    if (!/^\d{4}$/.test(t)) return null;
    var a = +t.slice(0, 2), b = +t.slice(2);
    if (a >= 23 && a <= 29 && b >= 1 && b <= 12) return MONTHS[b - 1] + " 20" + a;
    if (b >= 23 && b <= 29 && a >= 1 && a <= 12) return MONTHS[a - 1] + " 20" + b;
    return null;
  }

  function findFamily(lowerName) {
    var s = lowerName.replace(/^[-_.\s]+/, "");
    for (var i = 0; i < FAMILIES.length; i++) {
      var m = s.match(FAMILIES[i][0]);
      if (m) {
        var token = m[0];
        var rest = s.slice(token.length);
        var v = rest.match(/^[-_.\s]?v?(\d+(?:\.\d+)?)(?![\d.]*(?:[bmk](?:[-_.:\s]|$)|x\d))/);
        var display = s.slice(0, token.length + (v ? v[0].length : 0));
        return { name: FAMILIES[i][1], maker: FAMILIES[i][2], blurb: FAMILIES[i][3], version: v ? v[1] : null, token: display, idx: i };
      }
    }
    return null;
  }

  function findFamilyInside(lowerName, primary) {
    var words = lowerName.split(/[-_.\s]/);
    for (var w = 1; w < words.length; w++) {
      var sub = words.slice(w).join("-");
      for (var i = 0; i < FAMILIES.length; i++) {
        if (i === primary.idx || FAMILIES[i][1] === primary.name) continue;
        var m = sub.match(FAMILIES[i][0]);
        if (m && m[0].length >= 3) {
          primary.insideToken = words[w];
          return { name: FAMILIES[i][1], maker: FAMILIES[i][2], token: words[w] };
        }
      }
    }
    return null;
  }

  // ---------- Saved-data index ----------
  var STRIP = /(^|-)(gguf|mlx|awq|gptq|exl2|exl3|fp8|bf16|fp16|f16|int4|int8|nvfp4|mxfp4|w4a16|bnb|unsloth|dynamic|latest|\d-?bits?|q\d(_k)?(_[0-9a-z]+)*|iq\d(_[a-z]+)*|ud)(?=-|$)/gi;

  function coreKey(name) {
    var s = String(name).split("/").pop().toLowerCase().replace(/[:\s]/g, "-").replace(/\.gguf$/, "");
    var prev;
    do { prev = s; s = s.replace(STRIP, "$1"); } while (s !== prev);
    return norm(s);
  }

  function buildIndex(data) {
    var models = (data && data.models) || [];
    var byId = {}, byKey = {};
    models.forEach(function (m) {
      byId[m.n.toLowerCase()] = m;
      (m.g || []).forEach(function (g) { if (!byId[g.toLowerCase()]) byId[g.toLowerCase()] = m; });
      var k = coreKey(m.n);
      m._k = k; m._s = norm(m.n);
      (byKey[k] = byKey[k] || []).push(m);
    });
    return {
      models: models,
      generated: data && data.generated,
      find: function (res, c) {
        if (c.owner && c.model) {
          var hit = byId[(c.owner + "/" + c.model).toLowerCase()];
          if (hit) return { model: hit, how: "exact" };
        }
        var key = coreKey([c.model, c.tag].filter(Boolean).join("-"));
        if (c.source === "ollama") key = key.replace(/latest$/, "");
        if (!res.size && !res.experts && !res.active) {
          // Without a size, accept only an exact name match; anything else is a guess
          var plain = sizeOk(byKey[key], null);
          return plain.length && key.length >= 8 ? { model: best(plain), how: "same" } : null;
        }
        // Ollama's library versions are usually the chat-tuned ones
        if (c.source === "ollama") {
          var chatList = sizeOk((byKey[key + "instruct"] || []).concat(byKey[key + "it"] || []), res.size);
          if (chatList.length) return { model: best(chatList), how: "close" };
        }
        var list = sizeOk(byKey[key], res.size);
        if (list && list.length) return { model: best(list), how: "same" };
        // Allow the saved entry to add only "instruct", "it" or "chat"
        var cands = [];
        for (var k in byKey) {
          if (k.indexOf(key) === 0) {
            var extra = k.slice(key.length);
            if (/^(instruct|it|chat|hf|instructhf)?$/.test(extra)) cands = cands.concat(byKey[k]);
          }
        }
        cands = sizeOk(cands, res.size);
        if (cands.length) return { model: best(cands), how: "close" };
        return null;
      },
      suggest: function (q, limit) {
        var words = String(q || "").toLowerCase().split(/[\s/:_.-]+/).map(norm).filter(Boolean);
        if (!words.length) return [];
        var out = [];
        for (var i = 0; i < models.length && out.length < (limit || 8); i++) {
          var s = models[i]._s, ok = true;
          for (var w = 0; w < words.length; w++) if (s.indexOf(words[w]) === -1) { ok = false; break; }
          if (ok) out.push(models[i]);
        }
        return out;
      }
    };
  }
  // Drop saved entries whose parameter count disagrees with the size in the name
  function sizeOk(list, size) {
    // Name matches use only plain entries, never compressed copies like -bnb-4bit or -AWQ
    list = (list || []).filter(function (m) { return m._k === norm(m.n.split("/").pop()); });
    if (!size) return list;
    return list.filter(function (m) { return !m.p || (m.p / size > 0.6 && m.p / size < 1.6); });
  }
  // Prefer plain entries over compressed copies (like -FP8 or -AWQ), then the most downloaded
  function best(list) {
    return list.slice().sort(function (a, b) {
      var ca = a._k === norm(a.n.split("/").pop()) ? 1 : 0, cb = b._k === norm(b.n.split("/").pop()) ? 1 : 0;
      return (cb - ca) || ((b.d || 0) - (a.d || 0));
    })[0];
  }

  // ---------- Hardware fit (rough estimates) ----------
  // hw = { os: "win"|"linux"|"mac-arm"|"mac-intel", gpu: "none"|"igpu"|"aimax"|"nvidia"|"amd"|"intel", vram: GB, ram: GB }
  function estimate(res) {
    var params = (res.match && res.match.model.p) || res.size;
    if (!params && res.experts) params = res.experts.count * res.experts.each * 1e9 * 0.8;
    if (!params) return null;
    var active = (res.match && res.match.model.a) || res.active || params;
    var bits = res.bits, assumed = false, assumedLabel = "Q4_K_M (4-bit)";
    if (!bits) {
      assumed = true;
      bits = res.format === "original" ? 16 : 4.9;
      // gpt-oss ships in its own 4-bit format (MXFP4), slightly smaller than Q4_K_M
      if (res.family && res.family.name === "gpt-oss" && res.format !== "original") { bits = 4.25; assumedLabel = "MXFP4 (4-bit), the format gpt-oss ships in"; }
    }
    var weights = params * bits / 8 / 1e9;
    var need = weights * 1.1 + 1.0;
    var q4 = params * 4.9 / 8 / 1e9;
    return {
      params: params, active: active, bits: bits, assumedBits: assumed, assumedLabel: assumedLabel,
      downloadGB: weights, needGB: need, q4DownloadGB: q4, q4NeedGB: q4 * 1.1 + 1.0,
      activeGB: active * bits / 8 / 1e9
    };
  }

  function fit(res, hw) {
    var e = estimate(res);
    if (!hw || !hw.os) return { e: e, verdict: null };
    var fmt = res.format;
    var out = { e: e, verdict: null, label: "", detail: [], level: "" };
    if (fmt === "mlx" && hw.os !== "mac-arm") {
      out.verdict = "no"; out.label = "Won't run on this computer";
      out.detail.push("MLX files only run on Apple Silicon Macs. Look for a GGUF version of the same model instead.");
      return out;
    }
    if (/^(awq|gptq|exl2|exl3|autoround|bnb|onnx)$/.test(fmt || "")) {
      out.verdict = "no"; out.label = "Wrong format for beginners";
      out.detail.push("This format is meant for developer tools on NVIDIA graphics cards, not for Ollama or LM Studio. Look for a GGUF version of the same model.");
      return out;
    }
    if (res.kind === "ollama" && /(^|-)cloud$/.test(res.tag || "")) {
      out.verdict = "ok"; out.label = "Runs online, not on your computer";
      out.detail.push("Cloud tags run on Ollama's servers, so your hardware doesn't matter much. What you type is sent to those servers.");
      return out;
    }
    if (!e) { out.verdict = "unknown"; out.label = "Can't estimate"; out.detail.push("The name doesn't include a size, and this model isn't in the saved list."); return out; }

    var need = e.needGB;
    var useQ4 = fmt === "original";
    if (useQ4) {
      out.detail.push("These look like the original full-size files (about " + gb(e.downloadGB) + " GB). The estimate below is for a typical 4-bit GGUF copy instead, which is what most people download.");
      need = e.q4NeedGB;
    }
    var ram = +hw.ram || 0, vram = +hw.vram || 0;
    var activeGB = useQ4 ? e.active * 4.9 / 8 / 1e9 : e.activeGB;
    var gpu = hw.os === "mac-intel" ? "none" : (hw.gpu || "none");
    var card = /^(nvidia|amd|intel)$/.test(gpu) && vram > 0;

    if (hw.os === "mac-arm") {
      var usable = ram * 0.7;
      if (need <= usable) { out.verdict = "good"; out.label = "Runs well"; }
      else if (need <= ram * 0.85) { out.verdict = "tight"; out.label = "Tight fit"; out.detail.push("It may load if you close other apps, but it will be squeezed."); }
      else { out.verdict = "no"; out.label = "Too big for this Mac"; }
      out.detail.push("Needs roughly " + gb(need) + " GB. Macs share memory between the processor and graphics, and by default macOS lets the graphics side use only part of it (roughly two-thirds to three-quarters), so about " + gb(usable) + " GB of your " + ram + " GB is a safe budget.");
    } else if (card) {
      var gpuBudget = vram * 0.9 - 0.3;
      var sysBudget = Math.max(ram - 4, 0);
      if (need <= gpuBudget) { out.verdict = "good"; out.label = "Runs well"; out.detail.push("Fits entirely on your graphics card (needs roughly " + gb(need) + " GB of " + vram + " GB)."); }
      else if (need <= gpuBudget + sysBudget) { out.verdict = "slow"; out.label = "Runs, but slowly"; out.detail.push("Needs roughly " + gb(need) + " GB, more than your card's " + vram + " GB. The rest spills into regular memory, which is much slower."); }
      else { out.verdict = "no"; out.label = "Too big for this computer"; out.detail.push("Needs roughly " + gb(need) + " GB, more than your graphics card and memory combined can spare."); }
      if (gpu === "amd") out.detail.push("AMD support depends on the card model. Check Ollama's or LM Studio's list of supported cards.");
      if (gpu === "intel") out.detail.push("Support for Intel graphics varies by app. LM Studio and llama.cpp have options; check before relying on it.");
    } else if (gpu === "aimax") {
      // Ryzen AI Max ("Strix Halo"): fast shared memory; on Windows up to 96 GB of 128 GB can be set aside for graphics.
      var aiBudget = ram * 0.75 - 0.5;
      var allBudget = Math.max(ram - 4, 0);
      var sp = speed(BW.aimax, activeGB);
      if (need <= aiBudget) { out.verdict = sp.ok ? "good" : "slow"; out.label = sp.ok ? "Runs well" : "Runs, but slowly"; }
      else if (need <= allBudget) { out.verdict = "slow"; out.label = "Runs, but slowly"; out.detail.push("Too big for the graphics share alone, so part of it runs on the processor, which is slower."); }
      else if (need <= ram - 2) { out.verdict = "tight"; out.label = "Tight fit"; out.detail.push("It may load if you close other apps, but it will be squeezed and slow."); }
      else { out.verdict = "no"; out.label = "Too big for this computer"; }
      out.detail.push("Needs roughly " + gb(need) + " GB. Ryzen AI Max chips share fast memory between the processor and graphics. On Windows, up to three-quarters of it can be set aside for graphics in AMD's Variable Graphics Memory setting, which is about " + gb(ram * 0.75) + " GB of your " + ram + " GB. Linux can allow more.");
      if (out.verdict !== "no") out.detail.push(sp.text);
    } else {
      var budget = Math.max(ram - 4, 0);
      var igpu = gpu === "igpu";
      var sp2 = speed(igpu ? BW.igpu : BW.cpu, activeGB);
      if (need <= budget) { out.verdict = sp2.ok ? "good" : "slow"; out.label = sp2.ok ? "Runs well" : "Runs, but slowly"; }
      else if (need <= ram - 2) { out.verdict = "tight"; out.label = "Tight fit"; out.detail.push("It may load if you close other apps, but it will be squeezed."); }
      else { out.verdict = "no"; out.label = "Too big for this computer"; }
      out.detail.push((igpu
        ? "Built-in graphics share your system memory. "
        : "Without a graphics card it runs on the processor and regular memory. ") +
        "Needs roughly " + gb(need) + " GB; you have " + ram + " GB, with about 4 GB set aside for the system.");
      if (out.verdict !== "no") out.detail.push(sp2.text);
      if (igpu) out.detail.push("Ollama and LM Studio can use built-in AMD Radeon and Intel graphics through Vulkan on Windows and Linux. It helps, but memory speed still limits how fast answers appear. Support is newer, so if it seems slow, check that the app is using the graphics.");
      if (hw.os === "mac-intel") out.detail.push("On Intel Macs, plan on the processor doing the work.");
    }
    if (e.active < e.params * 0.6) out.detail.push("Because only about " + fmtCount(e.active) + " of its " + fmtCount(e.params) + " parameters work at a time, it responds faster than its full size suggests.");
    return out;
  }

  // Rough effective memory speed in GB/s. Writing each word means reading the
  // active part of the model from memory, so speed is about bandwidth / model size.
  // cpu: dual-channel DDR5 used by the processor; igpu: same memory used by built-in
  // graphics; aimax: Ryzen AI Max, rated 256 GB/s. These are estimates, not benchmarks.
  var BW = { cpu: 40, igpu: 55, aimax: 150 };
  function speed(bw, activeGB) {
    var t = bw / Math.max(activeGB, 0.1);
    if (t >= 20) return { ok: true, text: "Should respond quickly." };
    if (t >= 8) return { ok: true, text: "Should write answers at about reading speed." };
    if (t >= 3) return { ok: false, text: "Expect to wait while it writes each answer." };
    return { ok: false, text: "Expect it to be very slow." };
  }

  // ---------- How to get it ----------
  function howTo(res) {
    var steps = [];
    var link = null;
    var task = res.match && res.match.model.t;
    var famName = res.family && res.family.name;
    if (task === "automatic-speech-recognition" || task === "text-to-speech" || famName === "Whisper" || famName === "Kokoro" || res.purpose.indexOf("asr") > -1 || res.purpose.indexOf("tts") > -1) {
      steps.push({ text: "This is a speech model, not a chatbot. Chat apps like Ollama don't run it; look for a speech or transcription app that supports it." });
      if (res.owner && res.model) link = { href: "https://huggingface.co/" + res.owner + "/" + res.model, text: "Open on Hugging Face" };
      return { steps: steps, link: link };
    }
    var embedLike = task === "feature-extraction" || task === "sentence-similarity" || /^(BGE|Nomic Embed|mxbai|E5|MiniLM|Jina)$/.test(famName || "") || res.purpose.some(function (p) { return /^(embed|embedding|rerank|reranker)$/.test(p); });
    if (embedLike && (res.kind === "ollama" || res.kind === "name")) {
      steps.push({ text: "This is a search helper, not a chatbot, so you download it rather than chat with it:", code: "ollama pull " + (res.owner ? res.owner + "/" : "") + res.model + (res.tag ? ":" + res.tag : "") });
      return { steps: steps, link: { href: "https://ollama.com/library/" + res.model, text: "Look for it on ollama.com" } };
    }
    if (res.kind === "ollama") {
      var ref = (res.owner ? res.owner + "/" : "") + res.model + (res.tag ? ":" + res.tag : "");
      steps.push({ text: "In a terminal, after installing Ollama:", code: "ollama run " + ref });
      link = { href: "https://ollama.com/" + (res.owner ? res.owner + "/" : "library/") + res.model + "/tags", text: "See all versions on ollama.com" };
    } else if (res.kind === "ollama-hf") {
      steps.push({ text: "In a terminal, after installing Ollama:", code: "ollama run hf.co/" + res.owner + "/" + res.model + (res.tag ? ":" + res.tag : "") });
      link = { href: "https://huggingface.co/" + res.owner + "/" + res.model, text: "Open on Hugging Face" };
    } else if (res.owner && res.model) {
      link = { href: "https://huggingface.co/" + res.owner + "/" + res.model, text: "Open on Hugging Face" };
      if (res.format === "gguf") {
        steps.push({ text: "Ollama can download GGUF files straight from Hugging Face:", code: "ollama run hf.co/" + res.owner + "/" + res.model + (res.quant ? ":" + res.quant : "") });
        steps.push({ text: "Or search for \"" + res.model + "\" in LM Studio's model search." });
      } else if (res.format === "mlx") {
        steps.push({ text: "On an Apple Silicon Mac, search for \"" + res.model + "\" in LM Studio's model search." });
      } else if (res.format === "original" || !res.format) {
        var g = res.match && res.match.model.g;
        if (g && g.length) {
          steps.push({ text: "This is the original version. For Ollama, use a compressed GGUF copy, for example:", code: "ollama run hf.co/" + g[0] + ":Q4_K_M" });
          if (g.length > 1) steps.push({ text: "Other GGUF copies: " + g.slice(1).join(", ") });
        } else {
          steps.push({ text: "This looks like the original version. For Ollama or LM Studio, search Hugging Face for \"" + res.model + " GGUF\"." });
        }
      } else {
        steps.push({ text: "This format is for developer tools. For Ollama or LM Studio, search Hugging Face for \"" + res.model.replace(/-(awq|gptq|fp8|int4|int8|bnb.*)$/i, "") + " GGUF\"." });
      }
    } else if (res.kind === "file") {
      steps.push({ text: "A single GGUF file. You can load it in LM Studio or llama.cpp. To use it in Ollama, it's easier to find the Hugging Face page it came from." });
    } else {
      steps.push({ text: "If this is an Ollama name, try:", code: "ollama run " + res.model });
      link = { href: "https://ollama.com/library/" + res.model, text: "Look for it on ollama.com" };
    }
    return { steps: steps, link: link };
  }

  // ---------- Optional live lookup on Hugging Face ----------
  function hfLookup(id, fetchFn) {
    var f = fetchFn || (typeof fetch !== "undefined" ? fetch : null);
    if (!f) return Promise.reject(new Error("no fetch"));
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    return f("https://huggingface.co/api/models/" + id, ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { if (timer) clearTimeout(timer); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) {
        var cd = j.cardData || {};
        return {
          params: (j.gguf && j.gguf.total) || (j.safetensors && j.safetensors.total) || null,
          context: j.gguf && j.gguf.context_length || null,
          license: cd.license || null,
          task: j.pipeline_tag || null,
          base: Array.isArray(cd.base_model) ? cd.base_model[0] : cd.base_model || null,
          downloads: j.downloads || null,
          gated: !!j.gated
        };
      });
  }

  var api = { decode: decode, buildIndex: buildIndex, fit: fit, estimate: estimate, howTo: howTo, hfLookup: hfLookup, fmtCount: fmtCount, gb: gb, cleanInput: cleanInput };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Decoder = api;
})(typeof window !== "undefined" ? window : this);
