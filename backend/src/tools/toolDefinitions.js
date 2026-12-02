
const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "create_note",
      description: "Create and save a note for the authenticated user.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short note title." },
          content: { type: "string", description: "Full note content." },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Optional tags."
          }
        },
        required: ["title", "content"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_notes",
      description: "List the authenticated user's recent notes.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "integer", description: "Maximum number of notes, from 1 to 50." }
        },
        required: []
      }
    }
  },
  {
    type: "function",
    function: {
      name: "search_notes",
      description: "Search the authenticated user's notes by title or content.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Text to search for." }
        },
        required: ["query"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "update_note",
      description: "Request an update to an existing note. The user must confirm before the update is performed.",
      parameters: {
        type: "object",
        properties: {
          noteId: { type: "string", description: "ID of the note." },
          title: { type: "string", description: "New title, if changing it." },
          content: { type: "string", description: "New content, if changing it." },
          tags: { type: "array", items: { type: "string" } }
        },
        required: ["noteId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "delete_note",
      description: "Request deletion of a note. The user must confirm before deletion.",
      parameters: {
        type: "object",
        properties: {
          noteId: { type: "string", description: "ID of the note." }
        },
        required: ["noteId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "create_reminder",
      description: "Create a reminder for the authenticated user. Use an ISO 8601 date-time with timezone offset for dueAt.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Reminder title." },
          description: { type: "string", description: "Optional details." },
          dueAt: { type: "string", description: "Due date and time in ISO 8601 format." },
          timezone: { type: "string", description: "IANA timezone, for example Asia/Kolkata." }
        },
        required: ["title", "dueAt"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_reminders",
      description: "List the authenticated user's reminders.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["pending", "completed", "cancelled", "all"]
          },
          limit: { type: "integer" }
        },
        required: []
      }
    }
  },
  {
    type: "function",
    function: {
      name: "complete_reminder",
      description: "Request completion of a reminder. The user must confirm before it is marked completed.",
      parameters: {
        type: "object",
        properties: {
          reminderId: { type: "string", description: "ID of the reminder." }
        },
        required: ["reminderId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "delete_reminder",
      description: "Request deletion of a reminder. The user must confirm before deletion.",
      parameters: {
        type: "object",
        properties: {
          reminderId: { type: "string", description: "ID of the reminder." }
        },
        required: ["reminderId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "create_schedule",
      description: "Create a schedule entry for the authenticated user. Use ISO 8601 date-times with timezone offsets.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          startAt: { type: "string", description: "Start date and time in ISO 8601 format." },
          endAt: { type: "string", description: "Optional end date and time in ISO 8601 format." },
          location: { type: "string" },
          timezone: { type: "string", description: "IANA timezone, for example Asia/Kolkata." }
        },
        required: ["title", "startAt"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_schedules",
      description: "List the authenticated user's scheduled events.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["scheduled", "completed", "cancelled", "all"]
          },
          limit: { type: "integer" }
        },
        required: []
      }
    }
  },
  {
    type: "function",
    function: {
      name: "update_schedule",
      description: "Request an update to a schedule entry. The user must confirm before the update is performed.",
      parameters: {
        type: "object",
        properties: {
          scheduleId: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          startAt: { type: "string" },
          endAt: { type: "string" },
          location: { type: "string" }
        },
        required: ["scheduleId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "cancel_schedule",
      description: "Request cancellation of a schedule entry. The user must confirm before cancellation.",
      parameters: {
        type: "object",
        properties: {
          scheduleId: { type: "string" }
        },
        required: ["scheduleId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "Get current weather conditions and a short forecast for a specified location. Use this for weather questions. Do not guess weather data.",
      parameters: {
        type: "object",
        properties: {
          location: {
            type: "string",
            description: "City, town, or location to get weather for."
          },
          temperatureUnit: {
            type: "string",
            enum: ["celsius", "fahrenheit"],
            description: "Temperature unit. Defaults to celsius."
          }
        },
        required: ["location"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "search_web",
      description: "Search the web for current information, facts, news, and research. Return actual search results and never fabricate sources.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The topic or question to search for."
          },
          maxResults: {
            type: "integer",
            description: "Maximum number of search results, between 1 and 10."
          }
        },
        required: ["query"]
      }
    }
  }
];

export default toolDefinitions;
