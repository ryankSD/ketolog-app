// Throwaway cast test. Invented recipe, long enough to need scrolling.
window.CAST_TEST = {
  appId: '9FC6EA80',
  namespace: 'urn:x-cast:dev.headspin.ketolog',
  recipe: {
    title: 'Creamy chicken and cabbage',
    ingredients: [
      '4 chicken thighs',
      '¼ small green cabbage, sliced',
      '6 white mushrooms, sliced',
      '½ medium onion, diced',
      '2 cloves garlic, minced',
      '¼ cup heavy cream',
      '¼ cup chicken broth',
      '1 tbsp butter',
      '1 tbsp avocado oil',
      '1 tsp Dijon mustard',
      '½ tsp smoked paprika',
      '½ tsp dried thyme',
      '½ tsp salt',
      '¼ tsp black pepper',
      '2 tbsp grated parmesan',
      '1 tbsp chopped parsley',
    ],
    steps: [
      {
        title: 'Brown the chicken',
        uses: ['4 chicken thighs', '1 tbsp avocado oil', '½ tsp smoked paprika', '½ tsp salt', '¼ tsp black pepper'],
        text: 'Season the chicken. Cook in the oil over medium-high heat, about 6 minutes a side, until it reaches 165°F. Set aside.',
      },
      {
        title: 'Cook the vegetables',
        uses: ['1 tbsp butter', '¼ small green cabbage, sliced', '6 white mushrooms, sliced', '½ medium onion, diced', '2 cloves garlic, minced'],
        text: 'Melt the butter in the same pan. Add everything and cook until soft, about 8 minutes.',
      },
      {
        title: 'Finish the sauce',
        uses: ['¼ cup heavy cream', '¼ cup chicken broth', '1 tsp Dijon mustard', '½ tsp dried thyme', '2 tbsp grated parmesan'],
        text: 'Stir in the sauce ingredients and simmer until it coats a spoon, about 3 minutes.',
      },
      {
        title: 'Serve',
        uses: ['1 tbsp chopped parsley'],
        text: 'Return the chicken to the pan, spoon the sauce over it and top with parsley.',
      },
    ],
  },
};
