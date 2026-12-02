
import Groq from "groq-sdk";
import Memory from "../models/Memory.js";
import MemoryFolder from "../models/MemoryFolder.js";
import {
  generateEmbedding,
  EMBEDDING_MODEL
} from "./memoryRetrievalService.js";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

const categories = [
  "academics",
  "hobbies",
  "friends",
  "music",
  "preferences",
  "plans",
  "personal",
  "other"
];

const MAX_MEMORIES_PER_EXTRACTION = 5;
const MAX_EXISTING_MEMORIES = 200;
const RELATED_SIMILARITY_THRESHOLD = 0.68;

const frameworkNames = [
  "React",
  "Vue",
  "Angular",
  "Svelte",
  "Solid",
  "Next.js",
  "Nuxt",
  "Astro",
  "Remix",
  "Ember",
  "Backbone"
];

const escapeRegExp = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const frameworkPattern = frameworkNames
  .map(escapeRegExp)
  .sort((a, b) => b.length - a.length)
  .join("|");

// Identify messages that may contain useful long-term personal information.
const isLikelyMemoryCandidate = (message) => {
  if (!message || typeof message !== "string") {
    return false;
  }

  const text = message.trim();

  if (text.length < 8) {
    return false;
  }

  const patterns = [
    // English personal facts, goals and preferences
    /\b(i am|i'm|i have|i study|i work|i want|i plan|i prefer|i like|i dislike|i enjoy)\b/i,
    /\b(i'm learning|i am learning|i'm studying|i am studying)\b/i,
    /\b(i built|i created|i use|i'm using|i am using)\b/i,
    /\b(my goal|my project|my college|my career|my preference)\b/i,
    /\b(currently focusing|currently learning|working on)\b/i,

    // Personal dates and important events
    /\b(my birthday|my date of birth|my dob|my birth date)\b/i,
    /\b(i was born|i celebrate my birthday)\b/i,
    /\b(my anniversary|my family member's birthday)\b/i,

    // Explicit memory requests
    /\b(remember that|remember this|remember my|please remember|don't forget|do not forget)\b/i,
    /\b(from now on|going forward)\b/i,

    // Hinglish
    /\b(main|mai|mujhe|mera|meri|mere|hamara|hum)\b/i,
    /\b(seekh raha|seekh rahi|padh raha|padh rahi)\b/i,
    /\b(chahta hoon|chahti hoon|pasand hai|yaad rakhna)\b/i,

    // Hindi script
    /मैं|मुझे|मेरा|मेरी|मेरे|हमारा|सीख रहा|सीख रही|पढ़ रहा|पढ़ रही|याद रखना/
  ];

  return patterns.some((pattern) => pattern.test(text));
};

const parseJsonResponse = (raw) => {
  const cleaned = raw
    .replace(/```(?:json)?/gi, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");

    if (firstBrace === -1 || lastBrace === -1) {
      throw new Error("No JSON object found in model response.");
    }

    return JSON.parse(
      cleaned.slice(firstBrace, lastBrace + 1)
    );
  }
};

const cosineSimilarity = (a, b) => {
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    a.length === 0 ||
    a.length !== b.length
  ) {
    return 0;
  }

  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    magnitudeA += a[i] * a[i];
    magnitudeB += b[i] * b[i];
  }

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct /
    (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
};

const getImportance = (value, category, summary) => {
  const parsed = Number(value);

  if (
    Number.isFinite(parsed) &&
    parsed >= 1 &&
    parsed <= 5
  ) {
    return Math.round(parsed);
  }

  const text = `${category} ${summary}`.toLowerCase();

  if (
    text.includes("goal") ||
    text.includes("career") ||
    text.includes("project") ||
    text.includes("preference")
  ) {
    return 4;
  }

  return 3;
};

const getMemoryText = (title, summary) => {
  return `${title}. ${summary}`;
};

const findOrCreateFolder = async (userId, category) => {
  const folder = await MemoryFolder.findOne({
    userId,
    name: {
      $regex: `^${escapeRegExp(category)}$`,
      $options: "i"
    }
  });

  if (folder) {
    return folder;
  }

  const newFolder = await MemoryFolder.create({
    userId,
    name: category,
    description: `Automatically collected ${category} memories`
  });

  console.log(`Created memory folder: ${category}`);

  return newFolder;
};

// Detect explicit framework transitions from the user's own message.
const getFrameworkTransition = (userMessage) => {
  const text = userMessage.trim();

  const stoppedAndSwitchedPattern = new RegExp(
    String.raw`\b(?:stopped|quit|left)\s+(?:learning\s+)?(${frameworkPattern})\b[\s\S]{0,100}?\b(?:switched|changed|moved)\s+to\s+(${frameworkPattern})\b`,
    "i"
  );

  const switchedFromPattern = new RegExp(
    String.raw`\b(?:switched|changed|moved)\s+from\s+(${frameworkPattern})\s+to\s+(${frameworkPattern})\b`,
    "i"
  );

  const changedFromPattern = new RegExp(
    String.raw`\b(?:replaced)\s+(${frameworkPattern})\s+with\s+(${frameworkPattern})\b`,
    "i"
  );

  const patterns = [
    stoppedAndSwitchedPattern,
    switchedFromPattern,
    changedFromPattern
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match) {
      const fromFramework = match[1];
      const toFramework = match[2];

      if (
        fromFramework.toLowerCase() !==
        toFramework.toLowerCase()
      ) {
        return {
          fromFramework,
          toFramework
        };
      }
    }
  }

  return null;
};

const memoryContainsFramework = (memory, framework) => {
  const text = `${memory.title} ${memory.summary}`;

  return new RegExp(
    `\\b${escapeRegExp(framework)}\\b`,
    "i"
  ).test(text);
};

const getAllUserMemories = async (userId) => {
  return Memory.find({
    userId,
    isArchived: false
  })
    .sort({ updatedAt: -1 })
    .limit(MAX_EXISTING_MEMORIES);
};

// Save every framework transition without overwriting old timeline records.
const saveFrameworkTransition = async ({
  transition,
  conversation,
  userId
}) => {
  const { fromFramework, toFramework } = transition;
  const now = new Date();

  const folder = await findOrCreateFolder(
    userId,
    "academics"
  );

  const allMemories = await getAllUserMemories(userId);

  const currentTitle = "Current Framework";
  const currentSummary =
    `The user is currently learning ${toFramework}.`;

  const currentEmbedding = await generateEmbedding(
    getMemoryText(currentTitle, currentSummary)
  );

  const currentMemory = await Memory.create({
    userId,
    folderId: folder._id,
    title: currentTitle,
    summary: currentSummary,
    category: "academics",
    sourceConversationId: conversation._id,
    sourceMessageIds: [],
    lastMentionedAt: now,
    importance: 4,
    embedding: currentEmbedding,
    embeddingModel: EMBEDDING_MODEL,
    status: "active",
    timelineStatus: "current",
    validFrom: now,
    validUntil: null,
    replacedBy: null
  });

  let previousMemoriesFound = 0;

  for (const memory of allMemories) {
    const title = memory.title.trim().toLowerCase();

    if (
      memory.status === "conflict" ||
      memory.status === "outdated" ||
      memory.timelineStatus === "previous" ||
      title.startsWith("previous framework") ||
      !memoryContainsFramework(memory, fromFramework)
    ) {
      continue;
    }

    memory.status = "outdated";
    memory.timelineStatus = "previous";
    memory.validUntil = now;
    memory.replacedBy = currentMemory._id;

    if (!memory.validFrom) {
      memory.validFrom = memory.createdAt || now;
    }

    await memory.save();
    previousMemoriesFound += 1;

    console.log(
      `Moved framework memory to history: ${memory.title}`
    );
  }

  if (previousMemoriesFound === 0) {
    const previousTitle = `Previous Framework: ${fromFramework}`;
    const previousSummary =
      `Immediately before learning ${toFramework}, ` +
      `the user was learning ${fromFramework}.`;

    const previousEmbedding = await generateEmbedding(
      getMemoryText(previousTitle, previousSummary)
    );

    await Memory.create({
      userId,
      folderId: folder._id,
      title: previousTitle,
      summary: previousSummary,
      category: "academics",
      sourceConversationId: conversation._id,
      sourceMessageIds: [],
      lastMentionedAt: now,
      importance: 4,
      embedding: previousEmbedding,
      embeddingModel: EMBEDDING_MODEL,
      status: "outdated",
      timelineStatus: "previous",
      validFrom: now,
      validUntil: now,
      replacedBy: currentMemory._id
    });
  }

  console.log(
    `Framework timeline saved: ${fromFramework} → ${toFramework}`
  );
};

// Decide how a new fact relates to an existing memory.
const resolveMemoryRelationship = async (
  existingMemory,
  newMemory
) => {
  const completion = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [
      {
        role: "system",
        content: `
You are JOI's memory maintenance system.

Compare an existing saved memory with a newly extracted user fact.

Return exactly one action:
- "update": the new fact adds detail to the same fact or corrects its wording without ending the old fact's validity.
- "supersede": the user explicitly says the old fact, activity, goal, or situation has ended or been replaced by the new fact.
- "keep": the new fact adds nothing useful or repeats the existing fact.
- "conflict": the facts contradict each other and the user's intent is unclear.
- "new": they are related but represent separate facts and should be stored separately.

Rules:
- Choose "supersede" when the user clearly says they completed, finished, stopped, quit, or replaced an ongoing activity or goal represented by the existing memory.
- Example: "I finished my exam" supersedes "I am preparing for my exam".
- Example: "I no longer use Vue" supersedes "I use Vue".
- Do not supersede a fact merely because the user mentions a new learning topic.
- Do not assume that an activity has ended unless the user explicitly says so.
- If the user corrects a detail but the old fact is not a separate past period, choose "update".
- If the contradiction is unclear, choose "conflict".

Return only valid JSON:
{
  "action": "update"
}
`
      },
      {
        role: "user",
        content: JSON.stringify({
          existingMemory: {
            title: existingMemory.title,
            summary: existingMemory.summary
          },
          newMemory: {
            title: newMemory.title,
            summary: newMemory.summary
          }
        })
      }
    ],
    temperature: 0,
    max_tokens: 100
  });

  const raw = completion.choices[0]?.message?.content;

  if (!raw || !raw.trim()) {
    return "new";
  }

  try {
    const parsed = parseJsonResponse(raw);

    const allowedActions = [
      "update",
      "supersede",
      "keep",
      "conflict",
      "new"
    ];

    return allowedActions.includes(parsed.action)
      ? parsed.action
      : "new";
  } catch {
    return "new";
  }
};

const getExistingMemories = async (userId) => {
  return Memory.find({
    userId,
    isArchived: false,
    $or: [
      { status: "active" },
      { status: { $exists: false } }
    ]
  })
    .sort({ updatedAt: -1 })
    .limit(MAX_EXISTING_MEMORIES);
};

// Find similar memories and re-embed old-model memories when necessary.
const findSimilarMemory = async (
  title,
  summary,
  existingMemories
) => {
  const newEmbedding = await generateEmbedding(
    getMemoryText(title, summary)
  );

  const matches = [];

  for (const memory of existingMemories) {
    let memoryEmbedding = memory.embedding;

    if (
      !Array.isArray(memoryEmbedding) ||
      memoryEmbedding.length === 0 ||
      memory.embeddingModel !== EMBEDDING_MODEL
    ) {
      memoryEmbedding = await generateEmbedding(
        getMemoryText(memory.title, memory.summary)
      );

      memory.embedding = memoryEmbedding;
      memory.embeddingModel = EMBEDDING_MODEL;

      await memory.save();
    }

    const similarity = cosineSimilarity(
      newEmbedding,
      memoryEmbedding
    );

    if (similarity >= RELATED_SIMILARITY_THRESHOLD) {
      matches.push({ memory, similarity });
    }
  }

  matches.sort((a, b) => b.similarity - a.similarity);

  return {
    newEmbedding,
    matches: matches.slice(0, 5)
  };
};

// Deterministically recognise explicit completion of an ongoing activity.
const getExplicitSupersessionScore = (existingMemory, newMemory) => {
  const existingCategory = existingMemory.category || "other";
  const newCategory = newMemory.category || "other";

  if (existingCategory !== newCategory) {
    return 0;
  }

  const existingText =
    `${existingMemory.title || ""} ${existingMemory.summary || ""}`.toLowerCase();

  const newText =
    `${newMemory.title || ""} ${newMemory.summary || ""}`.toLowerCase();

  const describesOngoingActivity =
    /\b(preparing|studying|learning|working|building|developing|planning|trying|practicing|training|applying|searching|revising)\b/i.test(existingText);

  const explicitlyCompleted =
    /\b(finished|completed|wrapped\s+up|passed|submitted|graduated)\b/i.test(newText) ||
    /\bno\s+longer\s+(preparing|studying|learning|working|building|developing|planning|trying|practicing|training|applying|searching|revising)\b/i.test(newText);

  if (!describesOngoingActivity || !explicitlyCompleted) {
    return 0;
  }

  const ignoredWords = new Set([
    "the", "and", "for", "with", "from", "that", "this", "user",
    "was", "is", "are", "has", "have", "had", "been", "being",
    "preparing", "studying", "learning", "working", "building",
    "developing", "planning", "trying", "practicing", "training",
    "applying", "searching", "revising", "finished", "completed",
    "wrapped", "passed", "submitted", "graduated", "exam"
  ]);

  const getTokens = (value) =>
    value.match(/[a-z0-9]+/g)?.filter(
      (token) => token.length >= 3 && !ignoredWords.has(token)
    ) || [];

  const oldTokens = new Set(getTokens(existingText));
  const newTokens = new Set(getTokens(newText));

  let sharedTokens = 0;

  for (const token of oldTokens) {
    if (newTokens.has(token)) {
      sharedTokens += 1;
    }
  }

  return sharedTokens;
};

const saveMemoryItem = async ({
  item,
  conversation,
  userId,
  existingMemories
}) => {
  if (
    typeof item.title !== "string" ||
    typeof item.summary !== "string" ||
    !item.title.trim() ||
    !item.summary.trim()
  ) {
    console.log("Skipping invalid memory item.");
    return;
  }

  const title = item.title.trim();
  const summary = item.summary.trim();

  const category = categories.includes(item.category)
    ? item.category
    : "other";

  const importance = getImportance(
    item.importance,
    category,
    summary
  );

  const {
    newEmbedding,
    matches
  } = await findSimilarMemory(
    title,
    summary,
    existingMemories
  );

  const exactTitleMatch = existingMemories.find(
    (memory) =>
      memory.title.trim().toLowerCase() ===
      title.toLowerCase()
  );

  const candidateEntries = [];
  const seenCandidateIds = new Set();

  const explicitSupersessionCandidates = existingMemories
    .map((memory) => ({
      memory,
      similarity: 0,
      explicitSupersessionScore: getExplicitSupersessionScore(
        memory,
        { title, summary, category }
      )
    }))
    .filter((entry) => entry.explicitSupersessionScore > 0)
    .sort(
      (a, b) =>
        b.explicitSupersessionScore - a.explicitSupersessionScore
    )
    .slice(0, 5);

  for (const entry of explicitSupersessionCandidates) {
    const id = String(entry.memory._id);

    if (!seenCandidateIds.has(id)) {
      candidateEntries.push({
        ...entry,
        explicitSupersession: true
      });
      seenCandidateIds.add(id);
    }
  }

  if (exactTitleMatch) {
    const id = String(exactTitleMatch._id);

    if (!seenCandidateIds.has(id)) {
      candidateEntries.push({
        memory: exactTitleMatch,
        similarity: 1
      });
      seenCandidateIds.add(id);
    }
  }

  for (const match of matches) {
    const id = String(match.memory._id);

    if (!seenCandidateIds.has(id)) {
      candidateEntries.push(match);
      seenCandidateIds.add(id);
    }
  }

  const primaryCandidate = candidateEntries[0]?.memory || null;

  let candidate = primaryCandidate;
  let action = "new";
  let primaryAction = "new";

  for (const entry of candidateEntries) {
    const relationship = entry.explicitSupersession
      ? "supersede"
      : await resolveMemoryRelationship(
          entry.memory,
          { title, summary }
        );

    if (entry.memory === primaryCandidate) {
      primaryAction = relationship;
    }

    if (relationship === "supersede") {
      candidate = entry.memory;
      action = "supersede";
      break;
    }
  }

  if (action !== "supersede") {
    candidate = primaryCandidate;
    action = primaryAction;
  }

  const folder = await findOrCreateFolder(
    userId,
    category
  );

  if (action === "keep") {
    console.log(`Kept existing memory: ${candidate.title}`);
    return;
  }

  if (action === "update" && candidate) {
    candidate.title = title;
    candidate.summary = summary;
    candidate.category = category;
    candidate.folderId = folder._id;
    candidate.sourceConversationId = conversation._id;
    candidate.lastMentionedAt = new Date();
    candidate.importance = Math.max(
      candidate.importance || 3,
      importance
    );
    candidate.embedding = newEmbedding;
    candidate.embeddingModel = EMBEDDING_MODEL;
    candidate.status = "active";
    candidate.timelineStatus = "current";
    candidate.validUntil = null;
    candidate.replacedBy = null;

    if (!candidate.validFrom) {
      candidate.validFrom = new Date();
    }

    await candidate.save();

    console.log(`Updated similar memory: ${title}`);
    return;
  }

  if (action === "conflict" && candidate) {
    candidate.summary =
      `Conflicting information needs clarification. ` +
      `Previously saved: ${candidate.summary} ` +
      `New information: ${summary}`;

    candidate.status = "conflict";
    candidate.lastMentionedAt = new Date();
    candidate.embedding = await generateEmbedding(
      getMemoryText(candidate.title, candidate.summary)
    );
    candidate.embeddingModel = EMBEDDING_MODEL;

    await candidate.save();

    console.log(`Marked memory conflict: ${candidate.title}`);
    return;
  }

  if (action === "supersede" && candidate) {
    const now = new Date();

    let replacementMemory =
      exactTitleMatch &&
      String(exactTitleMatch._id) !== String(candidate._id)
        ? exactTitleMatch
        : null;

    if (replacementMemory) {
      replacementMemory.title = title;
      replacementMemory.summary = summary;
      replacementMemory.category = category;
      replacementMemory.folderId = folder._id;
      replacementMemory.sourceConversationId = conversation._id;
      replacementMemory.lastMentionedAt = now;
      replacementMemory.importance = Math.max(
        replacementMemory.importance || 3,
        importance
      );
      replacementMemory.embedding = newEmbedding;
      replacementMemory.embeddingModel = EMBEDDING_MODEL;
      replacementMemory.status = "active";
      replacementMemory.timelineStatus = "current";
      replacementMemory.validUntil = null;
      replacementMemory.replacedBy = null;

      if (!replacementMemory.validFrom) {
        replacementMemory.validFrom = replacementMemory.createdAt || now;
      }

      await replacementMemory.save();
    } else {
      replacementMemory = await Memory.create({
        userId,
        folderId: folder._id,
        title,
        summary,
        category,
        sourceConversationId: conversation._id,
        sourceMessageIds: [],
        lastMentionedAt: now,
        importance,
        embedding: newEmbedding,
        embeddingModel: EMBEDDING_MODEL,
        status: "active",
        timelineStatus: "current",
        validFrom: now,
        validUntil: null,
        replacedBy: null
      });
    }

    candidate.status = "outdated";
    candidate.timelineStatus = "previous";
    candidate.validUntil = now;
    candidate.replacedBy = replacementMemory._id;
    candidate.lastMentionedAt = now;

    if (!candidate.validFrom) {
      candidate.validFrom = candidate.createdAt || now;
    }

    await candidate.save();

    const candidateIndex = existingMemories.findIndex(
      (memory) => String(memory._id) === String(candidate._id)
    );

    if (candidateIndex !== -1) {
      existingMemories.splice(candidateIndex, 1);
    }

    existingMemories.push(replacementMemory);

    console.log(
      `Superseded memory: ${candidate.title} → ${replacementMemory.title}`
    );

    return;
  }

  const createdMemory = await Memory.create({
    userId,
    folderId: folder._id,
    title,
    summary,
    category,
    sourceConversationId: conversation._id,
    sourceMessageIds: [],
    lastMentionedAt: new Date(),
    importance,
    embedding: newEmbedding,
    embeddingModel: EMBEDDING_MODEL,
    status: "active",
    timelineStatus: "current",
    validFrom: new Date(),
    validUntil: null,
    replacedBy: null
  });

  existingMemories.push(createdMemory);

  console.log(`Created memory: ${title}`);
};

export const extractAndSaveMemories = async (
  conversation,
  userId
) => {
  try {
    if (!conversation?.messages || !userId) {
      console.log(
        "Memory extraction skipped: conversation or userId missing."
      );
      return;
    }

    const latestUserMessage = [...conversation.messages]
      .reverse()
      .find(
        (message) =>
          message.role === "user" &&
          typeof message.content === "string" &&
          message.content.trim().length > 0
      );

    if (!latestUserMessage) {
      console.log("Memory extraction skipped: no user message found.");
      return;
    }

    const userMessage = latestUserMessage.content.trim();

    // Framework transitions must be checked before the general filter.
    const frameworkTransition =
      getFrameworkTransition(userMessage);

    if (frameworkTransition) {
      await saveFrameworkTransition({
        transition: frameworkTransition,
        conversation,
        userId
      });

      console.log("Automatic memory extraction completed.");
      return;
    }

    // Avoid spending Groq tokens on ordinary conversational messages.
    if (!isLikelyMemoryCandidate(userMessage)) {
      console.log(
        "Memory extraction skipped: no likely personal memory detected."
      );
      return;
    }

    console.log(
      "Starting automatic memory extraction from 1 user message..."
    );

    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: [
        {
          role: "system",
          content: `
You are JOI's long-term memory extraction system.

Extract useful, factual information about the user from the user's message only.

Prioritize:
- Education, college and career goals
- Current learning topics and study goals
- Learning preferences and recurring difficulties
- Ongoing projects and technologies
- Stable response preferences
- Hobbies and interests
- Important personal dates, including birthdays and anniversaries
- Family members and important relationships
- Personal milestones and long-term plans
- Facts the user explicitly asks JOI to remember

MULTILINGUAL RULES:
- Understand English, Hindi, Hinglish and mixed-language messages.
- Understand informal Hindi transliteration.
- Extract facts regardless of the language used.
- Write titles and summaries in concise English.
- Preserve names, project names and technical terms exactly.
- Never infer a fact from ambiguous wording.

PERSONAL DATE RULES:
- Save the user's birthday when explicitly provided.
- Recognize statements such as "My birthday is 17 March",
  "I was born on 17 March", and "Remember my birthday".
- Save the date exactly as stated.
- Never invent a birth year or calculate an unstated date.
- If the user only says "my birthday is tomorrow",
  do not invent a calendar date.
- Store an explicitly provided birthday under the
  "personal" category.

MEMORY RULES:
- Extract clear first-person facts only.
- A single message may contain multiple useful facts.
- Do not save ordinary questions or one-time tasks.
- Do not use facts from assistant messages.
- Do not guess or invent details.
- Never save passwords, tokens or highly sensitive information.
- Avoid duplicates with different wording.
- Extract corrections when the user clearly corrects an old fact.
- Return an empty array if no useful long-term information is present.
- Return at most ${MAX_MEMORIES_PER_EXTRACTION} memories.
- Assign importance from 1 to 5:
  1 = minor temporary detail
  2 = useful but low priority
  3 = generally useful
  4 = important goal, preference or ongoing project
  5 = very important long-term information

Allowed categories: ${categories.join(", ")}

Return ONLY valid JSON:
{
  "memories": [
    {
      "title": "Short descriptive title",
      "summary": "One concise factual memory",
      "category": "academics",
      "importance": 3
    }
  ]
}
`
        },
        {
          role: "user",
          content: userMessage
        }
      ],
      temperature: 0.1,
      max_tokens: 500
    });

    const raw = completion.choices[0]?.message?.content;

    if (!raw || !raw.trim()) {
      console.log("Memory extraction returned an empty response.");
      return;
    }

    console.log("Memory extraction response:", raw);

    const parsed = parseJsonResponse(raw);

    if (!Array.isArray(parsed.memories)) {
      console.log("Memory extraction returned an invalid format.");
      return;
    }

    const memoriesToSave = parsed.memories.slice(
      0,
      MAX_MEMORIES_PER_EXTRACTION
    );

    if (memoriesToSave.length === 0) {
      console.log(
        "No useful long-term memories were found in the user's message."
      );
      console.log("Automatic memory extraction completed.");
      return;
    }

    const existingMemories = await getExistingMemories(userId);

    for (const item of memoriesToSave) {
      await saveMemoryItem({
        item,
        conversation,
        userId,
        existingMemories
      });
    }

    console.log("Automatic memory extraction completed.");
  } catch (error) {
    console.error("Memory extraction failed:", error);
  }
};
