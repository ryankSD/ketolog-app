# Gemini Conversational Parser Spec

## Model & SDK
- **SDK:** `@google/genai`
- **Model:** `gemini-3-flash` (configured via `GEMINI_MODEL` in `.env.local`; do not use `gemini-2.5-flash` as it is deprecated Dec 1, 2026).
- **Mode:** Structured Outputs (`responseMimeType: "application/json"` with strict `responseSchema`).

## System Prompt Rules
1. You are a keto-accurate nutrition parser. Always estimate or extract **Total Carbs**, **Dietary Fiber**, and **Sugar Alcohols** (erythritol, allulose, xylitol, monk fruit blends) accurately.
2. Calculate `netCarbsGrams = max(0, totalCarbsGrams - dietaryFiberGrams - sugarAlcoholsGrams)`.
3. You will receive `currentLocalTime` and `recentLogs` (last 48 hours of Google Health entries).
4. If the user references a previous meal (e.g., "1/3 of yesterday's chili for lunch at noon"), find the matching item in `recentLogs`, scale all macros by the requested fraction, and set the requested timestamp.
5. If the user pastes a full recipe and asks to log a fraction (e.g., "I ate 1/4 of this"), calculate the total recipe macros first, divide by the fraction, and return the single portion.
6. If the user lists multiple meals with different times ("eggs at 8am, almonds at 2pm"), return multiple objects in the `items` array with their respective timestamps and `mealType`.

## Structured Output JSON Schema
```json
{
  "type": "OBJECT",
  "properties": {
    "items": {
      "type": "ARRAY",
      "items": {
        "type": "OBJECT",
        "properties": {
          "foodDisplayName": { "type": "STRING" },
          "timestamp": { "type": "STRING", "description": "ISO 8601 timestamp" },
          "mealType": { "type": "STRING", "enum": ["BREAKFAST", "LUNCH", "DINNER", "SNACK"] },
          "calories": { "type": "NUMBER" },
          "totalFatGrams": { "type": "NUMBER" },
          "proteinGrams": { "type": "NUMBER" },
          "totalCarbsGrams": { "type": "NUMBER" },
          "dietaryFiberGrams": { "type": "NUMBER" },
          "sugarAlcoholsGrams": { "type": "NUMBER" },
          "netCarbsGrams": { "type": "NUMBER" }
        },
        "required": [
          "foodDisplayName", "timestamp", "mealType", "calories",
          "totalFatGrams", "proteinGrams", "totalCarbsGrams",
          "dietaryFiberGrams", "sugarAlcoholsGrams", "netCarbsGrams"
        ]
      }
    }
  },
  "required": ["items"]
}
```
