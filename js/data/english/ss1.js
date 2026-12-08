/* ══════════════════════════════════════════════════════════════════════
   📚 TA-SS1 — ĐỀ 1 · ĐỀ KIỂM TRA CUỐI KÌ I · TIẾNG ANH 9 · 35 câu
   Format mỗi câu: [ "nội dung", [A,B,C,D], [chỉ số đáp án đúng] ]
   ══════════════════════════════════════════════════════════════════════ */

const P_CLOZE = "Having a healthy lifestyle is very important. First, you should eat a balanced diet. Try to eat more vegetables and fruits, and (17) _______ fast food. Second, you need to exercise regularly. You don't have to go to the gym; you can just walk or cycle. Third, getting enough sleep is (18) _______. Teenagers should sleep for about 8 to 10 hours a night. (19) _______, you should drink plenty of water every day to keep your body hydrated. If you follow these tips, you will (20) _______ much healthier and happier. Remember, it's never too late to start taking care of (21) _______.";

const P_BATTRANG = "Bat Trang is a famous craft village in Hanoi. It is well-known for its beautiful ceramic products. The village has a long history dating back to the 11th century. In the past, people in Bat Trang only made simple items like bowls and plates. Today, they produce a wide variety of products, from household items to decorative art pieces.<br><br>Tourists coming to Bat Trang can visit the workshops to see how artisans make ceramics. They can also try making their own pottery, which is a very interesting experience. However, the village is now facing some challenges. The environment is being polluted by smoke and waste from the kilns. The local authorities are trying to find ways to solve this problem and preserve the village's traditional craft.";

const SECTIONS = [
  {
    title: "I. PHONETICS — Choose the word whose underlined part differs from that of the other three in pronunciation.",
    questions: [
      ["Choose the word whose underlined part is pronounced differently.",
        ["p<u>a</u>rk", "c<u>a</u>tch", "m<u>a</u>p", "f<u>a</u>ct"], [0]],
      ["Choose the word whose underlined part is pronounced differently.",
        ["t<u>ow</u>er", "sl<u>ow</u>er", "fl<u>ow</u>er", "p<u>ow</u>er"], [1]]
    ]
  },
  {
    title: "II. STRESS — Choose the word that differs from the other three in the position of stress.",
    questions: [
      ["Choose the word with a different stress pattern.",
        ["'famous", "re'duce", "'picture", "'travel"], [1]],
      ["Choose the word with a different stress pattern.",
        ["'holiday", "'celebrate", "a'mazing", "'decorate"], [2]]
    ]
  },
  {
    title: "III. VOCABULARY & GRAMMAR — Choose the correct answer to each question.",
    questions: [
      ["Doing exercises regularly helps you maintain your physical and ______ health.",
        ["mental", "stressful", "lucky", "natural"], [0]],
      ["Visitors can see the ancient temples when they ______ a tour around the old city.",
        ["take", "put", "fall", "keep"], [0]],
      ["It is ______ to ask someone about their salary in Vietnam.",
        ["amazing", "embarrassing", "brilliant", "helpless"], [1]],
      ["The local government is trying to ______ the traditional craft of making conical hats.",
        ["receive", "recognise", "preserve", "found"], [2]],
      ["When we were in Da Nang, we rented motorbikes to ______ around the city.",
        ["get", "take", "bring", "carry"], [0]],
      ["I feel terrible. I think I have ______ a stomachache.",
        ["got around", "cut down on", "come down with", "carried out"], [2]],
      ["If you finish your homework early, you ______ go out with your friends.",
        ["can", "can't", "must", "mustn't"], [0]],
      ["She ______ this type of food before, so she doesn't know how it tastes.",
        ["won't cook", "haven't cooked", "doesn't cook", "hasn't cooked"], [3]],
      ["My father hurt his back while he ______ the heavy furniture.",
        ["is moving", "was moving", "moves", "were moving"], [1]],
      ["Nam wishes he ______ English as fluently as his older sister.",
        ["speaks", "will speak", "can speak", "could speak"], [3]]
    ]
  },
  {
    title: "IV. COMMUNICATION — Choose the sentence that best completes each exchange.",
    questions: [
      ["Hoa gave Mai a handmade scarf for her birthday.<br><b>Mai:</b> \"Thank you so much for the lovely gift!\"<br><b>Hoa:</b> \"______\"",
        ["I'm sorry to hear that.", "You're welcome. I'm glad you like it.", "No, I don't think so.", "Yes, I'd love to."], [1]],
      ["Minh is late for class.<br><b>Minh:</b> \"I'm sorry I'm late, teacher. My bike broke down.\"<br><b>Teacher:</b> \"______\"",
        ["That's okay, Minh. Go to your seat.", "You're welcome, Minh.", "That's a good idea.", "Yes, please."], [0]]
    ]
  },
  {
    title: "V. CLOZE TEST — Read the passage and choose the word or phrase that best fits each numbered blank.",
    passage: P_CLOZE,
    questions: [
      ["Choose the best option for blank (17).", ["increase", "reduce", "put on", "take up"], [1]],
      ["Choose the best option for blank (18).", ["necessary", "unnecessary", "harmful", "boring"], [0]],
      ["Choose the best option for blank (19).", ["However", "Because", "Finally", "Although"], [2]],
      ["Choose the best option for blank (20).", ["feel", "make", "do", "have"], [0]],
      ["Choose the best option for blank (21).", ["yourself", "myself", "themselves", "himself"], [0]]
    ]
  },
  {
    title: "VI. READING — Read the passage about a craft village and choose the correct answer to each question.",
    passage: P_BATTRANG,
    questions: [
      ["What is the passage mainly about?",
        ["The history of Hanoi.", "A famous craft village in Vietnam.", "How to make ceramic products.", "Environmental problems in Hanoi."], [1]],
      ["What is Bat Trang famous for?",
        ["Silk products", "Wooden furniture", "Ceramic products", "Silver jewelry"], [2]],
      ["The word \"it\" in paragraph 1 refers to ______.",
        ["Bat Trang village", "the 11th century", "the history", "Bat Trang ceramic"], [0]],
      ["According to the passage, what can tourists do in Bat Trang?",
        ["Make their own pottery", "Go swimming in the river", "Buy modern clothes", "Learn how to cook traditional food"], [0]],
      ["The word \"preserve\" in paragraph 2 is closest in meaning to ______.",
        ["destroy", "change", "protect", "forget"], [2]],
      ["Why is the village facing environmental problems?",
        ["Because tourists litter too much.", "Because of smoke and waste from the kilns.", "Because the villagers cut down too many trees.", "Because there are too many vehicles."], [1]],
      ["What can be inferred about the local authorities?",
        ["They don't care about the village.", "They want to close the village.", "They are making efforts to protect the environment and the craft.", "They want to stop making ceramics."], [2]]
    ]
  },
  {
    title: "VII. SENTENCE TRANSFORMATION — Choose the sentence that is closest in meaning to each of the following sentences.",
    questions: [
      ["Hurry up, or you will miss the train.",
        ["If you don't hurry up, you will miss the train.", "If you hurry up, you will miss the train.", "Unless you don't hurry up, you will miss the train.", "If you miss the train, you will hurry up."], [0]],
      ["As the weather gets colder, people wear more warm clothes.",
        ["The colder the weather gets, the more warm clothes people wear.", "The more cold the weather gets, the more warm clothes people wear.", "The colder the weather gets, the most warm clothes people wear.", "The more warm clothes people wear, the colder the weather gets."], [0]],
      ["My brother doesn't know how he can play the guitar.",
        ["My brother doesn't know how playing the guitar.", "My brother doesn't know how play the guitar.", "My brother doesn't know how to play the guitar.", "My brother doesn't know to play the guitar."], [2]],
      ["\"I will visit my grandparents tomorrow,\" Lan said.",
        ["Lan said she will visit her grandparents tomorrow.", "Lan said she would visit her grandparents the next day.", "Lan said she visited her grandparents the next day.", "Lan said I would visit my grandparents tomorrow."], [1]],
      ["They built this temple many years ago.",
        ["This temple is built many years ago.", "This temple was built many years ago.", "This temple has been built many years ago.", "This temple were built many years ago."], [1]],
      ["\"Why don't we go to the cinema tonight?\" said Peter.",
        ["Peter suggested going to the cinema that night.", "Peter suggested to go to the cinema that night.", "Peter suggested we went to the cinema tonight.", "Peter suggested go to the cinema that night."], [0]],
      ["Although it rained heavily, they went for a picnic.",
        ["Despite the heavy rain, they went for a picnic.", "Because of the heavy rain, they went for a picnic.", "In spite of it rained heavily, they went for a picnic.", "Despite of the heavy rain, they went for a picnic."], [0]]
    ]
  }
];

/* ── FLATTEN ── */
const QUESTIONS = [];
const META = [];
SECTIONS.forEach((section, blockIdx) => {
  section.startIdx = QUESTIONS.length;
  section.questions.forEach((q, qIdx) => {
    QUESTIONS.push(q);
    META.push({ blockIdx, qIdx });
  });
});

export default { questions: QUESTIONS, sections: SECTIONS, meta: META };
