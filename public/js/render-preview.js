var DocPreview = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/render-preview.mjs
  var render_preview_exports = {};
  __export(render_preview_exports, {
    renderPreviewHTML: () => renderPreviewHTML
  });

  // src/shared/doc-skills/context.mjs
  function createDocContext(data) {
    return {
      data,
      logs: [],
      errors: [],
      failed: false,
      failReason: null
    };
  }

  // src/shared/doc-skills/registry.mjs
  var skills = [];
  function registerSkill(skill) {
    skills.push(skill);
  }
  function getSkills(stage) {
    return stage ? skills.filter((s) => s.stage === stage) : [...skills];
  }
  function clearSkills() {
    skills.length = 0;
  }
  var DEFAULT_STAGES = ["transform", "log"];
  function runPipeline(ctx, stages) {
    const stageOrder = stages || DEFAULT_STAGES;
    for (const stage of stageOrder) {
      for (const skill of getSkills(stage)) {
        try {
          ctx = skill.run(ctx);
        } catch (err) {
          if (skill.failMode === "critical") {
            ctx.failed = true;
            ctx.failReason = `[${skill.name}] ${err.message}`;
            ctx.errors.push(err);
            return ctx;
          }
          ctx.errors.push(err);
          ctx.logs.push(`[${skill.name}] WARN: ${err.message} -- skipped`);
        }
      }
    }
    return ctx;
  }

  // src/shared/doc-skills/trim-description.mjs
  var MAX_LENGTH = 80;
  function splitAtFirstSentence(text) {
    const dotIdx = text.indexOf(". ");
    const nlIdx = text.indexOf("\n");
    let splitAt = -1;
    if (dotIdx > 0 && dotIdx < MAX_LENGTH) {
      splitAt = dotIdx + 1;
    }
    if (nlIdx > 0 && nlIdx < MAX_LENGTH && (splitAt < 0 || nlIdx < splitAt)) {
      splitAt = nlIdx;
    }
    if (splitAt > 0) {
      return {
        title: text.slice(0, splitAt).trim(),
        rest: text.slice(splitAt).replace(/^[\s.]+/, "").trim()
      };
    }
    const lastComma = text.lastIndexOf(",", MAX_LENGTH);
    if (lastComma > 20) {
      return {
        title: text.slice(0, lastComma).trim(),
        rest: text.slice(lastComma + 1).trim()
      };
    }
    return {
      title: text.slice(0, MAX_LENGTH).trim(),
      rest: text.slice(MAX_LENGTH).trim()
    };
  }
  var trimDescriptionSkill = {
    name: "trim-description",
    stage: "transform",
    failMode: "graceful",
    run(ctx) {
      const data = ctx.data;
      if (!data) return ctx;
      if (typeof data.projectDescription === "string" && data.projectDescription.length > MAX_LENGTH) {
        const original = data.projectDescription;
        const { title, rest } = splitAtFirstSentence(original);
        data.projectDescription = title;
        if (rest) {
          data.serviceDetails = data.serviceDetails ? rest + "\n" + data.serviceDetails : rest;
        }
        ctx.logs.push(`[trim-description] Trimmed projectDescription from ${original.length} to ${title.length} chars`);
      }
      return ctx;
    }
  };

  // src/shared/doc-skills/strip-option-prefix.mjs
  var OPTION_PREFIX_RE = /^אופציה\s*\d+\s*[–—\-:]\s*/;
  var stripOptionPrefixSkill = {
    name: "strip-option-prefix",
    stage: "transform",
    failMode: "graceful",
    run(ctx) {
      const data = ctx.data;
      if (!data) return ctx;
      let count = 0;
      if (Array.isArray(data.pricingItems)) {
        for (const item of data.pricingItems) {
          if (!item || typeof item.description !== "string") continue;
          const original = item.description;
          const stripped = original.replace(OPTION_PREFIX_RE, "").trim();
          if (stripped !== original) {
            item.description = stripped;
            count++;
          }
        }
      }
      if (typeof data.serviceDetails === "string" && data.serviceDetails) {
        const optionCount = new Set(
          (data.pricingItems || []).map((i) => i.option).filter(Boolean)
        ).size;
        if (optionCount <= 1) {
          const lines = data.serviceDetails.split("\n");
          const cleaned = lines.map((line) => line.replace(OPTION_PREFIX_RE, "").trim()).filter((line) => !/אופציו?ת.*לבחירה|יש לבחור|המחיר.*לאופציה הנבחרת/i.test(line));
          const result = cleaned.join("\n");
          if (result !== data.serviceDetails) {
            data.serviceDetails = result;
            count++;
            ctx.logs.push(`[strip-option-prefix] Cleaned option labels from serviceDetails (single option)`);
          }
        }
      }
      if (count > 0 && !ctx.logs.some((l) => l.includes("serviceDetails"))) {
        ctx.logs.push(`[strip-option-prefix] Stripped option prefix from ${count} item(s)`);
      }
      return ctx;
    }
  };

  // src/shared/doc-skills/split-sentences.mjs
  function splitLine(line) {
    if (!line.includes(". ")) return [line];
    return line.split(". ").map((s) => s.trim()).filter(Boolean).map((s) => s.endsWith(".") ? s : s + ".");
  }
  var splitSentencesSkill = {
    name: "split-sentences",
    stage: "transform",
    failMode: "graceful",
    run(ctx) {
      const data = ctx.data;
      if (!data || typeof data.serviceDetails !== "string") return ctx;
      const original = data.serviceDetails;
      const lines = original.split("\n");
      const result = [];
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const parts = splitLine(trimmed);
        result.push(...parts);
      }
      const newValue = result.join("\n");
      if (newValue !== original) {
        data.serviceDetails = newValue;
        ctx.logs.push(`[split-sentences] Split serviceDetails from ${lines.length} to ${result.length} lines`);
      }
      return ctx;
    }
  };

  // src/shared/doc-skills/filter-meta-text.mjs
  var META_PATTERNS = [
    /אופציו?ת.*לבחירה/,
    /יש לבחור/,
    /בחר אחת/,
    /להלן.*אופציו?ת/,
    /שתי חלופות/,
    /יש.*לבחור.*אחת.*בלבד/
  ];
  function isMetaLine(line) {
    return META_PATTERNS.some((re) => re.test(line));
  }
  var filterMetaTextSkill = {
    name: "filter-meta-text",
    stage: "transform",
    failMode: "graceful",
    run(ctx) {
      const data = ctx.data;
      if (!data || typeof data.serviceDetails !== "string") return ctx;
      const lines = data.serviceDetails.split("\n");
      const filtered = [];
      let removedCount = 0;
      for (const line of lines) {
        if (isMetaLine(line.trim())) {
          removedCount++;
        } else {
          filtered.push(line);
        }
      }
      if (removedCount > 0) {
        data.serviceDetails = filtered.join("\n");
        ctx.logs.push(`[filter-meta-text] Removed ${removedCount} meta-text line(s)`);
      }
      return ctx;
    }
  };

  // src/shared/doc-skills/log-transforms.mjs
  function isLoggingEnabled() {
    if (typeof window !== "undefined") {
      return window.__DOC_SKILLS_LOG !== false;
    }
    if (typeof process !== "undefined" && process.env) {
      return process.env.DOC_SKILLS_LOG !== "0";
    }
    return true;
  }
  var logTransformsSkill = {
    name: "log-transforms",
    stage: "log",
    failMode: "graceful",
    run(ctx) {
      if (!isLoggingEnabled()) return ctx;
      if (ctx.logs.length > 0) {
        const logger = typeof console !== "undefined" ? console : null;
        if (logger) {
          logger.debug(`[doc-skills-pipeline] Processed document data:`, ...ctx.logs);
          if (ctx.errors.length > 0) {
            logger.warn(`[doc-skills-pipeline] ${ctx.errors.length} non-fatal error(s):`, ctx.errors);
          }
        }
      }
      return ctx;
    }
  };

  // src/shared/doc-skills/doctype-sections.mjs
  var doctypeSectionsSkill = {
    name: "doctype-sections",
    stage: "transform",
    failMode: "graceful",
    run(ctx) {
      const data = ctx.data;
      if (!data) return ctx;
      const docType = data.documentType || "quote";
      if (!data._sectionFlags) data._sectionFlags = {};
      data._sectionFlags.showSignature = docType === "contract" || docType === "workOrder";
      if (data._sectionFlags.showSignature === false) {
        ctx.logs.push(`[doctype-sections] Hiding signature for docType="${docType}"`);
      }
      return ctx;
    }
  };

  // src/shared/clause-resolver.mjs
  function resolveDocTypeKey(documentType) {
    return documentType === "quote" ? "quote" : documentType === "contract" ? "contract" : documentType === "cv" ? "cv" : "workOrder";
  }
  function resolveClauses(clausesDb, opts = {}) {
    const result = {};
    if (!clausesDb || !clausesDb.clauses) return result;
    const {
      documentType = "quote",
      serviceType = "",
      selectedClauses = null,
      clauseEdits = {},
      language = "he"
    } = opts;
    const docTypeKey = resolveDocTypeKey(documentType);
    let relevantClauseIds = null;
    if (serviceType && clausesDb.serviceTemplates) {
      const template = clausesDb.serviceTemplates.find((t) => t.type === serviceType);
      if (template && template.relevantClauses) {
        relevantClauseIds = new Set(template.relevantClauses);
      }
    }
    const hasSelection = Array.isArray(selectedClauses) && selectedClauses.length > 0;
    for (const categoryKey of Object.keys(clausesDb.clauses)) {
      const category = clausesDb.clauses[categoryKey];
      if (!category || !Array.isArray(category.clauses)) continue;
      result[categoryKey] = category.clauses.filter((c) => {
        if (!c.appliesTo || !c.appliesTo.includes(docTypeKey)) return false;
        if (hasSelection) return selectedClauses.includes(c.id);
        if (relevantClauseIds) return relevantClauseIds.has(c.id) || c.required;
        return true;
      }).map((c) => {
        const raw = clauseEdits[c.id] || c.text;
        const text = typeof raw === "object" ? raw[language] || raw.he || raw.en || "" : raw;
        return { id: c.id, text, required: !!c.required, appliesTo: c.appliesTo || [] };
      });
    }
    return result;
  }
  function getCategoryTexts(resolved, categoryKey) {
    if (!resolved || !resolved[categoryKey]) return [];
    return resolved[categoryKey].map((c) => c.text).filter(Boolean);
  }

  // src/shared/form-validation.mjs
  function normalizeText(s) {
    return String(s || "").replace(/^[•‣⁃◦•·‣\-–—]\s*/, "").toLowerCase().replace(/["'״׳“”‟"'`.,;:!?()\[\]{}־–—\-]/g, " ").replace(/\s+/g, " ").trim();
  }
  function tokens(s) {
    return normalizeText(s).split(" ").filter((w) => w.length >= 2);
  }
  function noteMatchesClause(noteLine, clauseTexts) {
    const noteNorm = normalizeText(noteLine);
    if (!noteNorm) return { redundant: false, clauseText: null };
    const noteTokens = tokens(noteLine);
    for (const clause of clauseTexts) {
      const clauseNorm = normalizeText(clause);
      if (!clauseNorm) continue;
      if (noteNorm.length >= 8 && (clauseNorm.includes(noteNorm) || noteNorm.includes(clauseNorm))) {
        return { redundant: true, clauseText: clause };
      }
      if (noteTokens.length >= 3) {
        const clauseTokenSet = new Set(tokens(clause));
        const shared = noteTokens.filter((t) => clauseTokenSet.has(t)).length;
        if (shared / noteTokens.length >= 0.7) {
          return { redundant: true, clauseText: clause };
        }
      }
    }
    return { redundant: false, clauseText: null };
  }
  function findRedundantNotes(noteLines, clauseTexts) {
    const kept = [];
    const redundant = [];
    for (const line of noteLines) {
      if (!line || !line.trim()) continue;
      const m = noteMatchesClause(line, clauseTexts);
      if (m.redundant) redundant.push({ line, clauseText: m.clauseText });
      else kept.push(line);
    }
    return { kept, redundant };
  }
  function allClauseTexts(resolved) {
    const out = [];
    for (const key of Object.keys(resolved || {})) {
      for (const c of resolved[key]) if (c.text) out.push(c.text);
    }
    return out;
  }

  // src/shared/doc-skills/dedupe-notes.mjs
  var dedupeNotesSkill = {
    name: "dedupe-notes",
    stage: "transform",
    failMode: "graceful",
    run(ctx) {
      const data = ctx.data;
      if (!data || !data.generalNotes || !data._clausesDb) return ctx;
      if (data.documentType === "cv") return ctx;
      const resolved = resolveClauses(data._clausesDb, {
        documentType: data.documentType || "quote",
        serviceType: data.serviceType || "",
        selectedClauses: data.selectedClauses || null,
        clauseEdits: data.clauseEdits || {},
        language: data.userProfile && data.userProfile.language || data.language || "he"
      });
      const clauseTexts = allClauseTexts(resolved);
      if (clauseTexts.length === 0) return ctx;
      const noteLines = data.generalNotes.split("\n").filter((l) => l.trim());
      const { kept, redundant } = findRedundantNotes(noteLines, clauseTexts);
      if (redundant.length > 0) {
        data.generalNotes = kept.join("\n");
        data._notesWarnings = redundant.map((r) => r.line.trim());
        ctx.logs.push(`[dedupe-notes] stripped ${redundant.length} note line(s) duplicating clauses`);
      }
      return ctx;
    }
  };

  // src/shared/doc-skills/index.mjs
  clearSkills();
  registerSkill(trimDescriptionSkill);
  registerSkill(stripOptionPrefixSkill);
  registerSkill(filterMetaTextSkill);
  registerSkill(splitSentencesSkill);
  registerSkill(doctypeSectionsSkill);
  registerSkill(dedupeNotesSkill);
  registerSkill(logTransformsSkill);
  function processDocData(data) {
    const ctx = createDocContext(data);
    const result = runPipeline(ctx);
    return {
      data: result.data,
      logs: result.logs,
      errors: result.errors,
      failed: result.failed,
      failReason: result.failReason
    };
  }

  // src/shared/doc-skills/service-options.mjs
  var OPTION_LINE_RE = /^אופציה\s*(\d+)\s*[–—\-:]\s*(.*)/;
  var OPTION_PREFIX_RE2 = /^אופציה\s*\d+\s*[–—\-:]\s*/;
  var DETAIL_BULLET_RE = /^[•\-]\s*/;
  var ANY_BULLET_RE = /^[•‣⁃◦•·‣\-–—]\s*/;
  var SENTENCE_SPLIT_RE = /(?<=\.)\s+/;
  var OPTION_META_RE = /אופציו?ת.*לבחירה|יש לבחור/i;
  function stripBullet(text) {
    return text.replace(ANY_BULLET_RE, "").trim();
  }
  function isOptionMetaLine(line) {
    return OPTION_META_RE.test(line);
  }
  function parseServiceDetails(serviceDetails) {
    const lines = String(serviceDetails || "").split("\n").filter((l) => l.trim());
    const options = [];
    const plainLines = [];
    let currentOpt = null;
    for (const line of lines) {
      const optMatch = line.match(OPTION_LINE_RE);
      if (optMatch) {
        const title = optMatch[2].trim().replace(OPTION_PREFIX_RE2, "").trim();
        const titleSentences = title.split(SENTENCE_SPLIT_RE).filter((s) => s.trim());
        currentOpt = {
          label: `\u05D0\u05D5\u05E4\u05E6\u05D9\u05D4 ${optMatch[1]}`,
          title: titleSentences[0] || title,
          details: titleSentences.slice(1)
        };
        options.push(currentOpt);
      } else if (currentOpt) {
        const cleaned = line.replace(DETAIL_BULLET_RE, "");
        const sentences = cleaned.split(SENTENCE_SPLIT_RE).filter((s) => s.trim());
        if (sentences.length > 1) {
          for (const s of sentences) currentOpt.details.push(s.trim());
        } else {
          currentOpt.details.push(cleaned);
        }
      } else {
        plainLines.push(line);
      }
    }
    return { options, plainLines };
  }

  // src/shared/doc-templates.mjs
  var DEFAULT_DOC_TEMPLATE = "standard";
  var DOC_TEMPLATES = [
    {
      key: "standard",
      name: "\u05E1\u05D8\u05E0\u05D3\u05E8\u05D8\u05D9",
      description: "\u05DE\u05D0\u05D5\u05D6\u05DF, \u05DB\u05D5\u05EA\u05E8\u05D5\u05EA \u05E2\u05DD \u05E4\u05E1 \u05E6\u05D3.",
      accent: "0F6674",
      ink: "1A1D23",
      muted: "6B7280",
      soft: "F1F7F8",
      line: "E5E7EB",
      page: null,
      font: "Heebo",
      body: 10.5,
      title: 20,
      heading: 11.5,
      before: 240,
      after: 100,
      headingStyle: "bar",
      tableStyle: "rules",
      partiesStyle: "panel",
      numbered: false,
      legalInQuotes: true
    },
    {
      key: "clear",
      name: "\u05D1\u05D4\u05D9\u05E8",
      description: "\u05E7\u05E6\u05E8 \u05D5\u05E6\u05E4\u05D5\u05E3. \u05D1\u05D4\u05E6\u05E2\u05EA \u05DE\u05D7\u05D9\u05E8, \u05D1\u05DC\u05D9 \u05E1\u05E2\u05D9\u05E4\u05D9\u05DD \u05DE\u05E9\u05E4\u05D8\u05D9\u05D9\u05DD.",
      accent: "2563EB",
      ink: "1F2937",
      muted: "6B7280",
      soft: "F3F6FD",
      line: "E5E7EB",
      page: null,
      font: "Heebo",
      body: 10.5,
      title: 20,
      heading: 10.5,
      before: 150,
      after: 70,
      headingStyle: "plain",
      tableStyle: "striped",
      partiesStyle: "plain",
      numbered: false,
      legalInQuotes: false
    },
    {
      key: "professional",
      name: "\u05DE\u05E7\u05E6\u05D5\u05E2\u05D9",
      description: "\u05DB\u05D5\u05EA\u05E8\u05D5\u05EA \u05E2\u05DC \u05E8\u05E7\u05E2 \u05DB\u05D7\u05D5\u05DC, \u05D8\u05D1\u05DC\u05D0\u05D5\u05EA \u05E2\u05DD \u05DE\u05E1\u05D2\u05E8\u05EA \u05DE\u05DC\u05D0\u05D4.",
      accent: "1E3A5F",
      ink: "1A1D23",
      muted: "5B6575",
      soft: "EEF4FA",
      line: "C9D3DE",
      page: null,
      font: "Heebo",
      body: 10.5,
      title: 20,
      heading: 11.5,
      before: 240,
      after: 120,
      headingStyle: "band",
      band: "D6E4F0",
      tableStyle: "grid",
      partiesStyle: "grid",
      numbered: false,
      legalInQuotes: true
    },
    {
      key: "creative",
      name: "\u05D9\u05E6\u05D9\u05E8\u05EA\u05D9",
      description: "\u05E8\u05D2\u05D5\u05E2 \u05D5\u05D0\u05D5\u05D5\u05E8\u05D9\u05E8\u05D9, \u05D8\u05D1\u05DC\u05D4 \u05D1\u05DC\u05D9 \u05E7\u05D5\u05D5\u05D9\u05DD.",
      accent: "C0614B",
      ink: "2B2622",
      muted: "756B63",
      soft: "FAFAF8",
      line: "E4DDD6",
      page: "FAFAF8",
      font: "Heebo Light",
      body: 10.5,
      title: 25,
      heading: 13.5,
      before: 330,
      after: 120,
      headingStyle: "dash",
      tableStyle: "open",
      partiesStyle: "plain",
      numbered: false,
      legalInQuotes: true
    },
    {
      key: "legal",
      name: "\u05DE\u05E9\u05E4\u05D8\u05D9",
      description: "\u05D1\u05DC\u05D9 \u05E6\u05D1\u05E2, \u05E1\u05E2\u05D9\u05E4\u05D9\u05DD \u05DE\u05DE\u05D5\u05E1\u05E4\u05E8\u05D9\u05DD \u05D5\u05D7\u05EA\u05D9\u05DE\u05D4 \u05E8\u05E9\u05DE\u05D9\u05EA.",
      accent: "111111",
      ink: "111111",
      muted: "444444",
      soft: "FFFFFF",
      line: "888888",
      page: null,
      font: "Heebo",
      body: 10,
      title: 19,
      heading: 10.5,
      before: 140,
      after: 60,
      headingStyle: "numbered",
      tableStyle: "grid",
      partiesStyle: "plain",
      numbered: true,
      legalInQuotes: true
    }
  ];
  function resolveDocTemplate(...keys) {
    for (const key of keys) {
      const found = DOC_TEMPLATES.find((t) => t.key === key);
      if (found) return found;
    }
    return DOC_TEMPLATES.find((t) => t.key === DEFAULT_DOC_TEMPLATE);
  }
  function showsClauseSection(template, documentType, categoryKey) {
    return template.legalInQuotes || documentType !== "quote" || categoryKey === "generalTerms";
  }
  var CLAUSE_SECTIONS = [
    { key: "clientObligations", title: "\u05D4\u05EA\u05D7\u05D9\u05D9\u05D1\u05D5\u05D9\u05D5\u05EA \u05D4\u05DC\u05E7\u05D5\u05D7" },
    { key: "earlyTermination", title: "\u05D4\u05E4\u05E1\u05E7\u05EA \u05E2\u05D1\u05D5\u05D3\u05D4 \u05DE\u05D5\u05E7\u05D3\u05DE\u05EA" },
    { key: "revisions", title: "\u05EA\u05D9\u05E7\u05D5\u05E0\u05D9\u05DD \u05D5\u05D4\u05E2\u05E8\u05D5\u05EA" },
    { key: "deliveryProcess", title: "\u05EA\u05D4\u05DC\u05D9\u05DA \u05E1\u05D9\u05D5\u05DD \u05D5\u05DE\u05E1\u05D9\u05E8\u05D4" },
    { key: "intellectualProperty", title: "\u05E7\u05E0\u05D9\u05D9\u05DF \u05E8\u05D5\u05D7\u05E0\u05D9, \u05E8\u05D9\u05E9\u05D5\u05D9 \u05D5\u05D0\u05D7\u05E8\u05D9\u05D5\u05EA" },
    { key: "aiDisclaimers", title: "\u05D4\u05E6\u05D4\u05E8\u05D5\u05EA \u05DC\u05E7\u05D5\u05D7 (AI \u05D2\u05E0\u05E8\u05D8\u05D9\u05D1\u05D9)" },
    { key: "warrantyAndCompletion", title: '\u05D4\u05D2\u05D3\u05E8\u05EA "\u05E1\u05D9\u05D5\u05DD" \u05D5\u05EA\u05E7\u05D5\u05E4\u05EA \u05D0\u05D7\u05E8\u05D9\u05D5\u05EA' },
    { key: "commercialResponsibility", title: "\u05D0\u05D7\u05E8\u05D9\u05D5\u05EA \u05DC\u05E9\u05D9\u05DE\u05D5\u05E9 \u05DE\u05E1\u05D7\u05E8\u05D9" },
    { key: "confidentiality", title: "\u05E1\u05D5\u05D3\u05D9\u05D5\u05EA" },
    { key: "projectTermination", title: "\u05E1\u05D9\u05D5\u05DD \u05D4\u05E4\u05E8\u05D5\u05D9\u05E7\u05D8" },
    { key: "generalTerms", title: "\u05EA\u05E0\u05D0\u05D9\u05DD \u05DB\u05DC\u05DC\u05D9\u05D9\u05DD" }
  ];
  function formatDocDate(value) {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (iso) return `${Number(iso[3])}.${Number(iso[2])}.${iso[1]}`;
    if (value) return String(value);
    const now = /* @__PURE__ */ new Date();
    return `${now.getDate()}.${now.getMonth() + 1}.${now.getFullYear()}`;
  }

  // src/quote-preview.mjs
  var esc = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  var formatPrice = (n) => (typeof n === "number" ? n : 0).toLocaleString("he-IL") + " \u20AA";
  var sumItems = (items) => items.reduce((sum, i) => sum + (i.quantity || 1) * (i.unitPrice || 0), 0);
  var linesOf = (text) => String(text || "").split("\n").filter((l) => l.trim());
  function templateCss(t) {
    const heading = {
      bar: "border-inline-start:3px solid var(--accent);padding-inline-start:8px;",
      band: `background:#${t.band};padding:4px 10px;`,
      numbered: "text-decoration:underline;",
      dash: "font-weight:400;",
      plain: ""
    }[t.headingStyle];
    const table = {
      rules: ".doc-table th,.doc-table td{border-bottom:1px solid var(--line)} .doc-table thead th{background:var(--soft);color:var(--accent)}",
      grid: `.doc-table th,.doc-table td{border:1px solid var(--line)} .doc-table thead th{background:${t.band ? "#" + t.band : "transparent"};color:var(--accent)}`,
      striped: ".doc-table thead th{color:var(--muted);border-bottom:1px solid var(--line)} .doc-table tbody tr:nth-child(odd) td{background:var(--soft)}",
      open: ".doc-table thead th,.doc-table td.quiet{color:var(--muted)} .doc-table tfoot td{border-top:1px solid var(--line)}"
    }[t.tableStyle];
    const parties = {
      panel: "padding:12px 14px;",
      grid: "background:var(--soft);border:1px solid var(--line);padding:10px;text-align:center;",
      plain: ""
    }[t.partiesStyle];
    const light = t.font === "Heebo Light";
    return `<style>
.doc-preview{--accent:#${t.accent};--ink:#${t.ink};--muted:#${t.muted};--soft:#${t.soft};--line:#${t.line};
  font-family:'Heebo',Arial,sans-serif;font-weight:${light ? 300 : 400};font-size:${t.body}pt;line-height:1.6;color:var(--ink);
  background:#${t.page || "FFFFFF"};max-width:210mm;min-height:297mm;margin:0 auto;padding:20mm 23mm;box-sizing:border-box;box-shadow:0 1px 6px rgba(0,0,0,.1)}
.doc-preview p,.doc-preview ul{margin:0}
.doc-header{${t.numbered ? "text-align:center;" : ""}padding-bottom:10px;margin-bottom:14px;${t.headingStyle === "dash" ? "" : `border-bottom:${{ clear: 2, professional: 3 }[t.key] || 1}px solid ${t.key === "standard" ? "var(--line)" : "var(--accent)"};`}}
.doc-title{margin:0;font-size:${t.title}pt;line-height:1.25;font-weight:${light ? 300 : 700};color:var(--accent)}
.doc-date,.doc-party small,.doc-sig-label,.doc-footer{color:var(--muted);font-size:9pt}
.doc-section{margin-top:${Math.round(t.before / 15)}px}
.doc-section-header{font-size:${t.heading}pt;font-weight:700;color:var(--accent);margin:0 0 ${Math.round(t.after / 15)}px;${heading}}
.doc-parties{display:grid;${t.partiesStyle === "panel" ? "background:var(--soft);border-radius:8px;" : ""}grid-template-columns:1fr 1fr;gap:${t.partiesStyle === "plain" ? "24px" : "0"}}
.doc-party{${parties}} .doc-party p:nth-of-type(1){font-weight:${light ? 500 : 700}}
.doc-list{padding-inline-start:20px;list-style:${t.numbered ? "none" : "disc"}} .doc-list.numbered{padding:0} .doc-list li{margin-bottom:3px}
.doc-table{width:100%;border-collapse:collapse;margin-bottom:6px} .doc-table th,.doc-table td{padding:6px 8px;text-align:start;vertical-align:top}
.doc-table thead th,.doc-table tfoot td{font-weight:${light ? 500 : 700}}
${table}
.doc-party+.doc-party{${t.partiesStyle === "grid" ? "border-inline-start:0;" : ""}} 
.doc-option-label{font-weight:700;margin:12px 0 6px !important}
.doc-payments{display:flex;margin-bottom:8px} .doc-payments>div{flex:1;border:1px solid var(--line);padding:8px 12px} .doc-payments>div+div{border-inline-start:0} .doc-payments span{color:var(--muted)}
.doc-signature,.doc-approval{margin-top:28px;break-inside:avoid;text-align:center} .doc-signature-title{font-weight:700}
.doc-sig-row{display:flex;gap:40px;margin-top:34px} .doc-sig-row>div{flex:1} .doc-sig-line{border-bottom:1px solid var(--muted);margin:0 15% 6px}
.doc-footer{margin-top:28px;padding-top:8px;border-top:1px solid var(--line);text-align:end}
</style>`;
  }
  function renderQuotePreview(data, clausesDb) {
    const {
      clientName = "",
      clientCompany = "",
      documentType = "quote",
      projectDescription = "",
      serviceDetails = "",
      pricingItems = [],
      paymentTerms = { type: "two", installments: [] },
      timeline = "",
      generalNotes = "",
      serviceType = "",
      selectedClauses = null,
      clauseEdits = {},
      userProfile = {}
    } = data;
    const t = resolveDocTemplate(data.docTemplate, userProfile.docTemplate);
    const resolved = resolveClauses(clausesDb, {
      documentType,
      serviceType,
      selectedClauses,
      clauseEdits,
      language: userProfile.language || "he"
    });
    const clauseTexts = (key) => getCategoryTexts(resolved, key);
    let section = 0;
    let clause = 0;
    const head = (title) => {
      section += 1;
      clause = 0;
      const lead = t.numbered ? `${section}. ` : t.headingStyle === "dash" ? "\u2014 " : "";
      return `<h2 class="doc-section-header">${lead}${esc(title)}</h2>`;
    };
    const list = (lines) => lines.length === 0 ? "" : `<ul class="doc-list doc-dash-list${t.numbered ? " numbered" : ""}">${lines.map((l) => {
      clause += 1;
      return `<li>${t.numbered ? `${section}.${clause} ` : ""}${esc(stripBullet(l))}</li>`;
    }).join("")}</ul>`;
    const parts = [templateCss(t), `<div class="doc-preview" data-doc-template="${t.key}" dir="rtl">`];
    const add = (title, build) => {
      const heading = head(title);
      parts.push(`<div class="doc-section">${heading}${build()}</div>`);
    };
    const titles = { quote: "\u05D4\u05E6\u05E2\u05EA \u05DE\u05D7\u05D9\u05E8", contract: "\u05D7\u05D5\u05D6\u05D4 \u05E2\u05D1\u05D5\u05D3\u05D4", workOrder: "\u05D4\u05D6\u05DE\u05E0\u05EA \u05E2\u05D1\u05D5\u05D3\u05D4" };
    const supplierLine = [userProfile.name || userProfile.nameEn, userProfile.title].filter(Boolean).join(" \xB7 ");
    parts.push(`<header class="doc-header"><h1 class="doc-title">${titles[documentType] || titles.quote}</h1><p class="doc-date">${esc([`\u05EA\u05D0\u05E8\u05D9\u05DA ${formatDocDate(data.date || data.documentDate)}`, supplierLine].filter(Boolean).join(" \xB7 "))}</p></header>`);
    const party = (label, lines) => `<div class="doc-party"><small>${label}</small>${lines.filter(Boolean).map((l) => `<p><bdi>${esc(l)}</bdi></p>`).join("")}</div>`;
    const parties = `<div class="doc-parties">${party("\u05DE\u05D0\u05EA", [userProfile.nameEn || userProfile.name, userProfile.company, userProfile.title, userProfile.email])}${party("\u05DC\u05DB\u05D1\u05D5\u05D3", [clientName, clientCompany])}</div>`;
    if (t.numbered) add("\u05D4\u05E6\u05D3\u05D3\u05D9\u05DD", () => parties);
    else parts.push(parties);
    if (projectDescription) {
      const lines = linesOf(projectDescription);
      add("\u05EA\u05D9\u05D0\u05D5\u05E8 \u05D4\u05E4\u05E8\u05D5\u05D9\u05E7\u05D8", () => t.numbered && lines.length > 1 ? list(lines) : lines.map((l) => `<p class="doc-paragraph">${esc(l)}</p>`).join(""));
    }
    if (serviceDetails) {
      add("\u05E4\u05D9\u05E8\u05D5\u05D8 \u05D4\u05E9\u05D9\u05E8\u05D5\u05EA", () => {
        const { options, plainLines } = parseServiceDetails(serviceDetails);
        const lines = plainLines.filter((l) => !(options.length > 0 && isOptionMetaLine(l)));
        const html = lines.map((l) => t.numbered || /^[•-]/.test(l) ? list([l]) : `<p class="doc-paragraph">${esc(l)}</p>`).join("");
        if (options.length === 0) return html;
        return `${html}<table class="doc-table doc-options-table"><thead><tr><th style="width:20%">\u05D0\u05D5\u05E4\u05E6\u05D9\u05D4</th><th>\u05E4\u05D9\u05E8\u05D5\u05D8</th></tr></thead><tbody>${options.map((o) => `<tr><td><b>${esc(o.label)}</b></td><td>${o.title ? `<b>${esc(o.title)}</b>` : ""}${o.details.length ? `<ul class="doc-list" style="list-style:disc">${o.details.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}</td></tr>`).join("")}</tbody></table>`;
      });
    }
    const pricingTable = (items) => `<table class="doc-table doc-pricing-table">
<thead><tr><th style="width:45%">\u05E4\u05D9\u05E8\u05D5\u05D8</th><th style="width:15%">\u05DB\u05DE\u05D5\u05EA</th><th style="width:20%">\u05DE\u05D7\u05D9\u05E8 \u05DC\u05D9\u05D7\u05D9\u05D3\u05D4</th><th style="width:20%">\u05E1\u05D4"\u05DB</th></tr></thead>
<tbody>${items.map((i) => `<tr><td>${esc(i.description)}</td><td class="quiet">${esc(i.quantity || 1)}</td><td class="quiet">${formatPrice(i.unitPrice)}</td><td>${formatPrice((i.quantity || 1) * (i.unitPrice || 0))}</td></tr>`).join("")}</tbody>
<tfoot><tr><td colspan="3">\u05E1\u05D4"\u05DB \u05DC\u05E4\u05E0\u05D9 \u05DE\u05E2"\u05DE</td><td>${formatPrice(sumItems(items))}</td></tr></tfoot></table>`;
    const optionOf = (i) => i.option != null ? String(i.option).trim() : "";
    const shared = pricingItems.filter((i) => !optionOf(i));
    const groups = {};
    for (const i of pricingItems) if (optionOf(i)) (groups[optionOf(i)] ||= []).push(i);
    const optionKeys = Object.keys(groups);
    if (pricingItems.length > 0) {
      add("\u05E2\u05DC\u05D5\u05EA", () => optionKeys.length === 0 ? pricingTable(pricingItems) : (shared.length ? pricingTable(shared) : "") + optionKeys.map((key) => {
        const first = groups[key][0]?.description;
        return `<p class="doc-option-label">${esc(`\u05D0\u05D5\u05E4\u05E6\u05D9\u05D4 ${key}${first ? ` \u2014 ${first}` : ""}`)}</p>${pricingTable([...shared, ...groups[key]])}`;
      }).join(""));
    }
    if (timeline) add("\u05DC\u05D5\u05D7\u05D5\u05EA \u05D6\u05DE\u05E0\u05D9\u05DD", () => list(linesOf(timeline)));
    if (paymentTerms?.installments?.length > 0) {
      add("\u05EA\u05DE\u05D5\u05E8\u05D4 \u05D5\u05EA\u05E0\u05D0\u05D9 \u05EA\u05E9\u05DC\u05D5\u05DD", () => {
        const installs = paymentTerms.installments;
        const totals = optionKeys.length ? optionKeys.map((key) => ({ label: `\u05D0\u05D5\u05E4\u05E6\u05D9\u05D4 ${key}`, total: sumItems(groups[key]) + sumItems(shared) })) : [{ label: null, total: sumItems(pricingItems) }];
        const cards = totals.map(({ label, total }) => {
          const amount = (i) => total > 0 ? `${formatPrice(Math.round(total * i.percentage / 100))} + \u05DE\u05E2"\u05DE` : "";
          const title = label && totals.length > 1 ? `<p class="doc-option-label">${esc(label)}</p>` : "";
          if (t.numbered) return title + list(installs.map((i) => `${i.percentage}% \u2013 ${i.description}${amount(i) ? ` \u05D1\u05E1\u05DA \u05E9\u05DC ${amount(i)}` : ""}`));
          return `${title}<div class="doc-payments">${installs.map((i) => `<div><b>${esc(i.percentage)}%</b> ${esc(i.description)}${amount(i) ? `<br><span>${amount(i)}</span>` : ""}</div>`).join("")}</div>`;
        }).join("");
        const invoice = selectedClauses?.includes("payment-invoice") ? [] : ["\u05DC\u05D0\u05D7\u05E8 \u05E7\u05D1\u05DC\u05EA \u05D4\u05EA\u05E9\u05DC\u05D5\u05DD \u05D4\u05DE\u05DC\u05D0 \u05EA\u05D9\u05E9\u05DC\u05D7 \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA \u05DE\u05E1."];
        return cards + list([...clauseTexts("paymentTerms"), ...invoice]);
      });
    }
    let notes = linesOf(generalNotes);
    if (notes.length === 1 && notes[0].includes(". ")) {
      notes = notes[0].split(/\.\s+/).filter((l) => l.trim()).map((l) => l.endsWith(".") ? l : l + ".");
    }
    if (notes.length > 0) add("\u05D4\u05E2\u05E8\u05D5\u05EA \u05DB\u05DC\u05DC\u05D9\u05D5\u05EA", () => list(notes));
    for (const { key, title } of CLAUSE_SECTIONS) {
      const texts = showsClauseSection(t, documentType, key) ? clauseTexts(key) : [];
      if (texts.length > 0) add(title, () => list(texts));
    }
    const signRow = (labels) => `<div class="doc-sig-row">${labels.map((l) => `<div><div class="doc-sig-line"></div><div class="doc-sig-label">${l}</div></div>`).join("")}</div>`;
    if (t.numbered) parts.push(`<div class="doc-section">${head("\u05D7\u05EA\u05D9\u05DE\u05D5\u05EA")}</div>`);
    if (data._sectionFlags?.showSignature) {
      const binding = selectedClauses?.includes("general-signature-binding") ? "" : '<p class="doc-signature-title">\u05D7\u05EA\u05D9\u05DE\u05D4 \u05E2\u05DC \u05DE\u05E1\u05DE\u05DA \u05D6\u05D4 \u05DE\u05D4\u05D5\u05D5\u05D4 \u05D0\u05D9\u05E9\u05D5\u05E8 \u05D5\u05D4\u05EA\u05D7\u05D9\u05D9\u05D1\u05D5\u05EA \u05DC\u05DB\u05DC \u05D4\u05E8\u05E9\u05D5\u05DD \u05DC\u05E2\u05D9\u05DC</p>';
      parts.push(`<div class="doc-signature">${binding}${signRow(["\u05E9\u05DD \u05D4\u05DC\u05E7\u05D5\u05D7", "\u05D7\u05EA\u05D9\u05DE\u05D4 \u05D5\u05D7\u05D5\u05EA\u05DE\u05EA", "\u05EA\u05D0\u05E8\u05D9\u05DA"])}${signRow(["\u05E9\u05DD \u05DE\u05D1\u05E6\u05E2 \u05D4\u05E2\u05D1\u05D5\u05D3\u05D4", "\u05D7\u05EA\u05D9\u05DE\u05D4 \u05D5\u05D7\u05D5\u05EA\u05DE\u05EA", "\u05EA\u05D0\u05E8\u05D9\u05DA"])}</div>`);
    } else {
      parts.push(`<div class="doc-approval">${signRow(["\u05D4\u05DC\u05E7\u05D5\u05D7", "\u05D4\u05E1\u05E4\u05E7"])}</div>`);
    }
    const contact = [userProfile.email, userProfile.website, userProfile.phone].filter(Boolean).join(" | ");
    parts.push(`<div class="doc-footer"><b>${esc(supplierLine)}</b><br><bdi dir="ltr">${esc(contact)}</bdi></div>`, "</div>");
    return parts.join("\n");
  }

  // src/render-preview.mjs
  function esc2(str) {
    if (!str) return "";
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function normalizeArray(value) {
    if (Array.isArray(value)) return value.filter(Boolean);
    if (typeof value === "string" && value.trim()) return value.split("\n").map((v) => v.trim()).filter(Boolean);
    return [];
  }
  function buildCvFallbackSections(data) {
    const sections = [];
    const timeline = normalizeArray(data.timeline);
    const notes = normalizeArray(data.notes);
    if (timeline.length > 0) sections.push({ title: "\u05E0\u05D9\u05E1\u05D9\u05D5\u05DF / \u05E6\u05D9\u05E8 \u05D6\u05DE\u05DF", items: timeline });
    if (notes.length > 0) sections.push({ title: "\u05DE\u05D9\u05D3\u05E2 \u05E0\u05D5\u05E1\u05E3", items: notes });
    return sections;
  }
  var PREVIEW_CSS = `
<style>
.doc-preview {
  font-family: 'Heebo', Arial, sans-serif;
  font-size: 11pt;
  color: #1a1a1a;
  background: #fff;
  max-width: 210mm;
  min-height: 297mm;
  margin: 0 auto;
  padding: 22mm 24mm 26mm 24mm;
  box-shadow: 0 1px 6px rgba(0,0,0,0.10);
  line-height: 1.6;
  box-sizing: border-box;
}
.doc-paragraph {
  margin: 0 0 6px 0;
  text-align: justify;
}
.cv-header {
  text-align: center;
  margin-bottom: 18px;
}
.cv-name {
  font-size: 26pt;
  font-weight: 700;
  margin: 0 0 2px 0;
  color: #111827;
}
.cv-headline {
  margin: 0 0 6px 0;
  color: #374151;
  font-size: 12.5pt;
}
.cv-contact {
  direction: ltr;
  unicode-bidi: plaintext;
  color: #374151;
  font-size: 9.5pt;
  margin: 0;
}
.cv-section-title {
  border-bottom: 2px solid #0F6674;
  color: #0F6674;
  font-size: 13pt;
  font-weight: 700;
  margin: 16px 0 8px 0;
  padding-bottom: 3px;
}
.cv-role {
  font-weight: 700;
  margin: 8px 0 3px 0;
}
.cv-list {
  margin: 0 20px 0 0;
  padding: 0 20px 0 0;
}
.cv-list li {
  margin-bottom: 3px;
}
</style>
`;
  function renderCvPreviewHTML(data) {
    const cv = data.cvData || {};
    const fullName = cv.fullName || data.clientName || data.userProfile?.nameEn || data.userProfile?.name || "\u05E7\u05D5\u05E8\u05D5\u05EA \u05D7\u05D9\u05D9\u05DD";
    const headline = cv.headline || data.projectDescription || data.userProfile?.title || "";
    const location = cv.location || "";
    const profile = cv.profile || data.serviceDetails || "";
    const phone = cv.phone || data.userProfile?.phone || "";
    const email = cv.email || data.userProfile?.email || "";
    const website = cv.website || data.userProfile?.website || "";
    const links = Array.isArray(cv.links) ? cv.links : [];
    const sections = normalizeArray(cv.sections);
    const fallbackSections = sections.length > 0 ? [] : buildCvFallbackSections(data);
    const contactParts = [phone, email, website, ...links.map((link) => link.url ? `${link.label || ""}: ${link.url}`.trim() : link.label).filter(Boolean)];
    const parts = [PREVIEW_CSS, '<div class="doc-preview" dir="rtl">'];
    parts.push('<header class="cv-header">');
    parts.push(`<h1 class="cv-name">${esc2(fullName)}</h1>`);
    if (headline || location) parts.push(`<p class="cv-headline">${esc2([headline, location].filter(Boolean).join(" \xB7 "))}</p>`);
    if (contactParts.length > 0) parts.push(`<p class="cv-contact">${contactParts.map(esc2).join(" \xB7 ")}</p>`);
    parts.push("</header>");
    if (profile) {
      parts.push("<section>");
      parts.push('<h2 class="cv-section-title">\u05E4\u05E8\u05D5\u05E4\u05D9\u05DC</h2>');
      parts.push(`<p class="doc-paragraph">${esc2(profile)}</p>`);
      parts.push("</section>");
    }
    for (const section of [...sections, ...fallbackSections]) {
      if (!section || !section.title) continue;
      parts.push("<section>");
      parts.push(`<h2 class="cv-section-title">${esc2(section.title)}</h2>`);
      for (const item of normalizeArray(section.items)) {
        if (typeof item === "string") {
          parts.push(`<ul class="cv-list"><li>${esc2(item)}</li></ul>`);
          continue;
        }
        const role = [item.title, item.organization].filter(Boolean).join(" \u2014 ");
        const roleLine = item.dates || item.date ? `${role}   ${item.dates || item.date}` : role;
        if (roleLine) parts.push(`<p class="cv-role">${esc2(roleLine)}</p>`);
        const bullets = normalizeArray(item.bullets || item.details || item.description);
        if (bullets.length > 0) {
          parts.push('<ul class="cv-list">');
          bullets.forEach((bullet) => parts.push(`<li>${esc2(bullet)}</li>`));
          parts.push("</ul>");
        }
      }
      parts.push("</section>");
    }
    const skills2 = normalizeArray(cv.skills);
    if (skills2.length > 0) {
      parts.push('<section><h2 class="cv-section-title">\u05DB\u05D9\u05E9\u05D5\u05E8\u05D9\u05DD \u05D5\u05DB\u05DC\u05D9\u05DD</h2><ul class="cv-list">');
      for (const skillGroup of skills2) {
        if (typeof skillGroup === "string") {
          parts.push(`<li>${esc2(skillGroup)}</li>`);
        } else {
          const items = normalizeArray(skillGroup.items).join(", ");
          const line = [skillGroup.category, items].filter(Boolean).join(" \u2014 ");
          if (line) parts.push(`<li>${esc2(line)}</li>`);
        }
      }
      parts.push("</ul></section>");
    }
    const languages = normalizeArray(cv.languages);
    if (languages.length > 0) {
      parts.push('<section><h2 class="cv-section-title">\u05E9\u05E4\u05D5\u05EA</h2><ul class="cv-list">');
      languages.forEach((language) => parts.push(`<li>${esc2(language)}</li>`));
      parts.push("</ul></section>");
    }
    parts.push("</div>");
    return parts.join("\n");
  }
  function renderPreviewHTML(data, options = {}) {
    if (options.clausesDb) data._clausesDb = options.clausesDb;
    processDocData(data);
    if (data.documentType === "cv") return renderCvPreviewHTML(data);
    return renderQuotePreview(data, options.clausesDb || null);
  }
  return __toCommonJS(render_preview_exports);
})();
