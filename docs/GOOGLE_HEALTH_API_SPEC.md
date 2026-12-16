# Google Health API (v4) Integration Spec

## Base URL & Auth
- **Base URL:** `https://health.googleapis.com/v4`
- **Scopes:**
  - `https://www.googleapis.com/auth/googlehealth.nutrition.readonly`
  - `https://www.googleapis.com/auth/googlehealth.nutrition.writeonly`
- **OAuth Gotcha:** Do **not** pass `include_granted_scopes=true` in the OAuth authorization URL (mixing legacy Google Fit scopes causes 403 errors on the Health API data plane).

## 1. Create a Nutrition Log (Anonymous Food)
- **Endpoint:** `POST /users/me/dataTypes/nutrition-log/dataPoints`
- **Sugar Alcohol Workaround:** If `sugarAlcoholsGrams > 0`, append `[SA:<grams>g]` to `foodDisplayName` (e.g., `"Keto Bar [SA:4g]"`) so the dashboard can parse it back out on read without altering raw carbs/fiber in Google Health.

### Example POST Payload
```json
{
  "nutritionLog": {
    "foodDisplayName": "Homemade Keto Chili (1/3 batch) [SA:0g]",
    "mealType": "LUNCH",
    "interval": {
      "startTime": "2026-11-27T12:30:00Z",
      "endTime": "2026-11-27T12:30:00Z"
    },
    "energy": { "kcal": 420 },
    "totalFat": { "grams": 28 },
    "totalCarbohydrate": { "grams": 14 },
    "nutrients": [
      { "nutrient": "PROTEIN", "quantity": { "grams": 32 } },
      { "nutrient": "DIETARY_FIBER", "quantity": { "grams": 6 } }
    ]
  }
}
```

## 2. Read Nutrition Logs (Today + Yesterday for Leftover Context)
- **Endpoint:** `GET /users/me/dataTypes/nutrition-log/dataPoints`
- Filter by the last 48 hours so the dashboard displays today's entries while passing the last 48 hours of entries to Gemini as context for leftover commands ("log 1/3 of yesterday's chili").
- **Net Carb Formula on Read:**
  `netCarbs = totalCarbohydrate.grams - (DIETARY_FIBER.grams || 0) - parsedSugarAlcoholsFromName`

## 3. Delete & Edit Entries
- **Important:** Anonymous food logs cannot be edited in place, and direct HTTP `DELETE` requests to individual data point URIs return `404 Not Found`.
- **Delete:** Always use the `batchDelete` method on `nutrition-log/dataPoints:batchDelete` passing the `dataPoint` resource `name` (`users/{user}/dataTypes/nutrition-log/dataPoints/{id}`).
- **Edit:** Implement as `batchDelete` on the old entry followed by `POST` with the updated payload. Carry over every item in `nutrients` that the app doesn't show (`otherNutrients`, e.g. `SODIUM`), or it is lost. The same applies to restoring a deleted entry.
