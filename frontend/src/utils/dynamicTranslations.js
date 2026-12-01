/**
 * FitTrack AI - Dynamic Content Translations (Backend Catalog, Diet Plans, Muscles & Exercise Cards)
 * Keys are exact English strings returned by FastAPI routers or static exerciseData.js.
 */
export const DYNAMIC_TRANSLATIONS = {
  // Workout Difficulties
  "Beginner": { mr: "नवशिक्या", hi: "शुरुआती" },
  "Intermediate": { mr: "मध्यम", hi: "मध्यम" },
  "Advanced": { mr: "प्रगत", hi: "उन्नत" },
  "High Intensity": { mr: "उच्च तीव्रता", hi: "उच्च तीव्रता" },

  // Equipment
  "Dumbbells / Barbell": { mr: "डंबेल्स / बारबेल", hi: "डम्बल / बारबेल" },
  "Barbell / Dumbbells": { mr: "बारबेल / डंबेल्स", hi: "बारबेल / डम्बल" },
  "Dumbbells": { mr: "डंबेल्स", hi: "डम्बल" },
  "Dumbbells / Bench": { mr: "डंबेल्स / बेंच", hi: "डम्बल / बेंच" },
  "No Equipment / Bodyweight": { mr: "साधनाशिवाय / बॉडीवेट", hi: "बिना उपकरण / बॉडीवेट" },
  "Bodyweight": { mr: "बॉडीवेट", hi: "बॉडीवेट" },
  "Mat": { mr: "मॅट", hi: "मैट" },
  "No Equipment": { mr: "साधनाशिवाय", hi: "बिना उपकरण" },
  "Home / Bodyweight": { mr: "घरगुती / बॉडीवेट", hi: "घरेलू / बॉडीवेट" },
  "None": { mr: "काहीही नाही", hi: "कोई नहीं" },

  // Workout Names
  "Hypertrophy Upper Body Heavy": { mr: "हायपरट्रॉफी अपर बॉडी हेवी", hi: "हाइपरट्रॉफी अपर बॉडी हेवी" },
  "Hypertrophy Upper Body": { mr: "हायपरट्रॉफी अपर बॉडी", hi: "हाइपरट्रॉफी अपर बॉडी" },
  "Mass Builder Lower Body": { mr: "मास बिल्डर लोअर बॉडी", hi: "मास बिल्डर लोअर बॉडी" },
  "Upper Body Strength": { mr: "अपर बॉडी स्ट्रेंथ", hi: "अपर बॉडी स्ट्रेंथ" },
  "Fat Burning HIIT Blast": { mr: "फॅट बर्निंग HIIT ब्लास्ट", hi: "फैट बर्निंग HIIT ब्लास्ट" },
  "HIIT Workout Cardio MetCon": { mr: "HIIT कार्डिओ मेटकॉन वर्कआउट", hi: "HIIT वर्कआउट कार्डियो मेटकॉन" },
  "Core Workout Shredder": { mr: "कोर वर्कआउट श्रेडर", hi: "कोर वर्कआउट श्रेडर" },
  "Chest & Triceps Sculptor": { mr: "छाती आणि ट्रायसेप्स स्कल्प्टर", hi: "चेस्ट और ट्राइसेप्स स्कल्प्टर" },
  "Back & Biceps Pull Power": { mr: "पाठ आणि बायसेप्स पुल पॉवर", hi: "बैक और बाइसेप्स पुल पावर" },
  "Shoulder Workout Crusher": { mr: "खांदा वर्कआउट क्रशर", hi: "शोल्डर वर्कआउट क्रशर" },
  "Beginner Full Body": { mr: "सुरुवातीचा संपूर्ण शरीर व्यायाम", hi: "शुरुआती फुल बॉडी" },
  "Home Workout Functional": { mr: "घरगुती फंक्शनल वर्कआउट", hi: "घरेलू फंक्शनल वर्कआउट" },
  "No Equipment Workout": { mr: "साधनाशिवाय वर्कआउट", hi: "बिना उपकरण वर्कआउट" },

  // Workout Descriptions
  "Progressive overload focused upper body session designed to stimulate maximum muscle tissue hypertrophy.": {
    mr: "स्नायूंची कमाल वाढ (हायपरट्रॉफी) होण्यासाठी प्रोग्रेसिव्ह ओव्हरलोडवर आधारित अपर बॉडी सत्र.",
    hi: "मांसपेशियों की अधिकतम वृद्धि (हाइपरट्रॉफी) को बढ़ावा देने के लिए प्रोग्रेसिव ओवरलोड आधारित अपर बॉडी सत्र।"
  },
  "Heavy quad and glute compound volume targeting leg hypertrophy and power.": {
    mr: "पायांचे स्नायू आणि ताकद वाढवण्यासाठी क्वाड्स आणि ग्लूट्सवर केंद्रित हेवी कंपाउंड सत्र.",
    hi: "पैरों की मांसपेशियों और शक्ति को बढ़ाने के लिए क्वाड्स और ग्लूट्स पर केंद्रित हेवी कंपाउंड सत्र।"
  },
  "Strength overload training for shoulders, chest, and arms.": {
    mr: "खांदे, छाती आणि हातांच्या ताकदीसाठी स्ट्रेंथ ओव्हरलोड प्रशिक्षण.",
    hi: "कंधों, छाती और बांहों की ताकत बढ़ाने के लिए स्ट्रेंथ ओवरलोड प्रशिक्षण।"
  },
  "High tempo metabolic circuit targeting continuous fat oxidation and cardiovascular endurance.": {
    mr: "सतत चरबी कमी करण्यासाठी आणि हृदय व फुफ्फुसांची क्षमता वाढवण्यासाठी वेगवान मेटाबोलिक सर्किट.",
    hi: "निरंतर फैट बर्न करने और कार्डियो सहनशक्ति बढ़ाने के लिए तेज़ मेटाबोलिक सर्किट।"
  },
  "Fast-paced interval conditioning designed to boost excess post-exercise oxygen consumption (EPOC).": {
    mr: "व्यायामानंतरही कॅलरी बर्न (EPOC) वाढवण्यासाठी वेगवान इंटरव्हल कंडिशनिंग.",
    hi: "व्यायाम के बाद भी कैलोरी बर्न (EPOC) बढ़ाने के लिए तेज़ इंटरवल कंडीशनिंग।"
  },
  "Targeted abdominal conditioning to tone midsection and improve posture stability.": {
    mr: "पोटाचा भाग मजबूत करण्यासाठी आणि शरीराचा समतोल सुधारण्यासाठी लक्ष्यित कोर प्रशिक्षण.",
    hi: "पेट की मांसपेशियों को टोन करने और शरीर का संतुलन सुधारने के लिए लक्षित कोर प्रशिक्षण।"
  },
  "Focused pushing muscle building routine to pack size onto chest and arms.": {
    mr: "छाती आणि हातांचा आकार वाढवण्यासाठी पुशिंग स्नायूंवर आधारित व्यायाम पद्धती.",
    hi: "छाती और बांहों का आकार बढ़ाने के लिए पुशिंग मांसपेशियों पर आधारित व्यायाम रूटीन।"
  },
  "Comprehensive pulling workout designed for V-taper back development and peak bicep curls.": {
    mr: "व्ही-शेप पाठ आणि मजबूत बायसेप्स घडवण्यासाठी संपूर्ण पुलिंग वर्कआउट.",
    hi: "वी-टेपर बैक और मजबूत बाइसेप्स बनाने के लिए संपूर्ण पुलिंग वर्कआउट।"
  },
  "3D shoulder builder focusing on lateral, anterior, and posterior deltoids.": {
    mr: "खांद्यांच्या सर्व बाजूंच्या (लॅटरल, अँटीरियर, पोस्टीरियर) स्नायूंसाठी 3D शोल्डर व्यायाम.",
    hi: "कंधे के सभी हिस्सों (लैटरल, एंटीरियर और पोस्टीरियर डेल्टॉइड) के लिए 3D शोल्डर बिल्डर।"
  },
  "Perfect baseline routine designed to establish movement fundamentals and functional mobility.": {
    mr: "व्यायामाची मूलभूत हालचाल आणि शरीराची लवचिकता विकसित करण्यासाठी उत्तम सुरुवातीचा व्यायाम.",
    hi: "व्यायाम की बुनियादी गति और लचीलापन विकसित करने के लिए आदर्श शुरुआती रूटीन।"
  },
  "Convenient zero-equipment workout that can be performed anywhere in 25 minutes.": {
    mr: "कोणत्याही साधनाशिवाय कुठेही २५ मिनिटांत करता येणारा सोयीस्कर व्यायाम.",
    hi: "बिना किसी उपकरण के कहीं भी 25 मिनट में किया जाने वाला सुविधाजनक वर्कआउट।"
  },
  "Pure bodyweight session focusing on core strength, leg stability, and stamina.": {
    mr: "कोरची ताकद, पायांची स्थिरता आणि स्टॅमिना वाढवणारे शुद्ध बॉडीवेट सत्र.",
    hi: "कोर की ताकत, पैरों की स्थिरता और स्टैमिना बढ़ाने वाला शुद्ध बॉडीवेट सत्र।"
  },

  // 15 Exercise Names
  "Squat": { mr: "स्क्वॅट", hi: "स्क्वाट" },
  "Push-up": { mr: "पुश-अप", hi: "पुश-अप" },
  "Lunge": { mr: "लंज", hi: "लंज" },
  "Bicep Curl": { mr: "बायसेप कर्ल", hi: "बाइसेप कर्ल" },
  "Hammer Curl": { mr: "हॅमर कर्ल", hi: "हैमर कर्ल" },
  "Shoulder Press": { mr: "शोल्डर प्रेस", hi: "शोल्डर प्रेस" },
  "Lateral Raise": { mr: "लॅटरल रेज", hi: "लैटरल रेज़" },
  "Tricep Dip": { mr: "ट्रायसेप डिप", hi: "ट्राइसेप डिप" },
  "Plank": { mr: "प्लँक", hi: "प्लैंक" },
  "Sit-up": { mr: "सिट-अप", hi: "सिट-अप" },
  "Crunch": { mr: "क्रंच", hi: "क्रंच" },
  "Leg Raise": { mr: "लेग रेज", hi: "लेग रेज़" },
  "Jumping Jack": { mr: "जंपिंग जॅक", hi: "जंपिंग जैक" },
  "Mountain Climber": { mr: "माउंटन क्लायंबर", hi: "माउंटेन क्लाइंबर" },
  "Burpee": { mr: "बर्पी", hi: "बर्पी" },

  // Muscles & Tags
  "Chest": { mr: "छाती", hi: "छाती" },
  "Biceps": { mr: "बायसेप्स", hi: "बाइसेप्स" },
  "Shoulders": { mr: "खांदे", hi: "कंधे" },
  "Triceps": { mr: "ट्रायसेप्स", hi: "ट्राइसेप्स" },
  "Arms": { mr: "हात", hi: "बांहें" },
  "Quadriceps": { mr: "क्वाड्रिसेप्स", hi: "क्वाड्रिसेप्स" },
  "Quads": { mr: "क्वाड्स", hi: "क्वाड्स" },
  "Hamstrings": { mr: "हॅमस्ट्रिंग्ज", hi: "हैमस्ट्रिंग्स" },
  "Glutes": { mr: "ग्लूट्स", hi: "ग्लूट्स" },
  "Full Body": { mr: "संपूर्ण शरीर", hi: "पूरा शरीर" },
  "Cardio": { mr: "कार्डिओ", hi: "कार्डियो" },
  "Core": { mr: "कोर", hi: "कोर" },
  "Lower Body": { mr: "लोअर बॉडी", hi: "निचला शरीर" },
  "Abs": { mr: "पोटाचे स्नायू", hi: "एब्स" },
  "Obliques": { mr: "ऑब्लिक्स", hi: "ऑब्लिक्स" },
  "Pectorals": { mr: "पेक्टोरल्स", hi: "पेक्टोरल्स" },
  "Anterior Deltoids": { mr: "अँटीरियर डेल्टॉइड्स", hi: "एंटीरियर डेल्टॉइड्स" },
  "Anterior Deltoid": { mr: "अँटीरियर डेल्टॉइड", hi: "एंटीरियर डेल्टॉइड" },
  "Lateral Deltoid": { mr: "लॅटरल डेल्टॉइड", hi: "लैटरल डेल्टॉइड" },
  "Rear Deltoids": { mr: "रीअर डेल्टॉइड्स", hi: "रियर डेल्टॉइड्स" },
  "Side Deltoids": { mr: "साईड डेल्टॉइड्स", hi: "साइड डेल्टॉइड्स" },
  "Deltoids": { mr: "डेल्टॉइड्स", hi: "डेल्टॉइड्स" },
  "Latissimus Dorsi": { mr: "लॅटिसिमस डॉर्सी", hi: "लैटिसिमस डॉर्सी" },
  "Traps": { mr: "ट्रॅप्स", hi: "ट्रैप्स" },
  "Brachialis": { mr: "ब्रॅकियालिस", hi: "ब्रैकियालिस" },
  "Forearms": { mr: "मनगट व फोरआर्म्स", hi: "फोरआर्म्स" },
  "Legs": { mr: "पाय", hi: "पैर" },
  "Lower Abs": { mr: "खालचे पोटाचे स्नायू", hi: "निचले एब्स" },
  "Upper Abs": { mr: "वरचे पोटाचे स्नायू", hi: "ऊपरी एब्स" },
  "Lower Abdominals": { mr: "खालचे पोटाचे स्नायू", hi: "निचले एब्स" },
  "Abdominals": { mr: "पोटाचे स्नायू", hi: "पेट की मांसपेशियां" },
  "Rectus Abdominis": { mr: "रेक्टस अ‍ॅबडोमिनिस", hi: "रेक्टस एबडोमिनिस" },
  "Hip Flexors": { mr: "हिप फ्लेक्सर्स", hi: "हिप फ्लेक्सर्स" },
  "Lower Back": { mr: "कंबर व खालची पाठ", hi: "निचली पीठ" },
  "Full Body Cardio": { mr: "संपूर्ण शरीर कार्डिओ", hi: "पूरा शरीर कार्डियो" },
  "Chest & Shoulders": { mr: "छाती आणि खांदे", hi: "छाती और कंधे" },

  // Diet Goals & Meal Times (ai.py)
  "Weight Gain (Caloric Surplus)": { mr: "वजन वाढवणे (कॅलरी सरप्लस)", hi: "वजन बढ़ाना (कैलोरी सरप्लस)" },
  "Weight Loss (Caloric Deficit)": { mr: "वजन कमी करणे (कॅलरी डेफिसिट)", hi: "वजन घटाना (कैलोरी डेफिसिट)" },
  "Muscle Hypertrophy (Clean Bulk)": { mr: "स्नायू वाढ (क्लीन बल्क)", hi: "मांसपेशियों की वृद्धि (क्लीन बल्क)" },
  "General Wellness & Fitness": { mr: "सामान्य आरोग्य आणि फिटनेस", hi: "सामान्य स्वास्थ्य और फिटनेस" },
  "Breakfast": { mr: "नाश्ता", hi: "नाश्ता" },
  "Mid-Morning Snack": { mr: "सकाळचा हलका आहार", hi: "सुबह का हल्का नाश्ता" },
  "Lunch": { mr: "दुपारचे जेवण", hi: "दोपहर का भोजन" },
  "Pre-Workout": { mr: "व्यायामापूर्वीचा आहार", hi: "वर्कआउट से पहले का आहार" },
  "Dinner": { mr: "रात्रीचे जेवण", hi: "रात का भोजन" },

  // Diet Meals (ai.py)
  "Oatmeal with whole milk, banana, peanut butter & 4 egg whites": {
    mr: "फुल क्रीम दुधात ओटमील, केळी, पीनट बटर आणि ४ अंड्याचा पांढरा भाग",
    hi: "फुल क्रीम दूध में ओटमील, केला, पीनट बटर और 4 अंडे की सफेदी"
  },
  "Greek yogurt, mixed nuts & honey shake": {
    mr: "ग्रीक दही, सुकामेवा आणि मधाचा शेक",
    hi: "ग्रीक दही, मिक्स ड्राई फ्रूट्स और शहद का शेक"
  },
  "Grilled chicken breast, 2 cups brown rice & roasted veggies": {
    mr: "ग्रिल्ड चिकन ब्रेस्ट, २ कप ब्राऊन राइस आणि भाजलेल्या भाज्या",
    hi: "ग्रिल्ड चिकन ब्रेस्ट, 2 कप ब्राउन राइस और भुनी हुई सब्जियाँ"
  },
  "Whole grain toast with avocado & sliced turkey": {
    mr: "होल ग्रेन टोस्ट, अ‍ॅव्होकॅडो आणि टर्कीचे काप",
    hi: "होल ग्रेन टोस्ट, एवोकाडो और टर्की स्लाइस"
  },
  "Salmon fillet, baked sweet potato & steamed asparagus": {
    mr: "सॅल्मन मासा, भाजलेले रताळे आणि वाफवलेली शतावरी",
    hi: "सैल्मन फिलेट, बेक्ड शकरकंद और स्टीम्ड शतावरी"
  },
  "3 egg white omelet with spinach, tomatoes & green tea": {
    mr: "पालक व टोमॅटोसह ३ अंड्यांच्या पांढऱ्या भागाचे ऑम्लेट आणि ग्रीन टी",
    hi: "पालक और टमाटर के साथ 3 अंडे की सफेदी का ऑमलेट और ग्रीन टी"
  },
  "Apple slices with 1 tbsp almond butter": {
    mr: "सफरचंदाचे काप आणि १ चमचा बदाम बटर",
    hi: "सेब के टुकड़े और 1 बड़ा चम्मच बादाम बटर"
  },
  "Large grilled chicken salad with olive oil & lemon dressing": {
    mr: "ऑलिव्ह ऑईल आणि लिंबू ड्रेसिंगसह ग्रिल्ड चिकन सॅलड",
    hi: "ऑलिव ऑयल और नींबू ड्रेसिंग के साथ बड़ा ग्रिल्ड चिकन सलाद"
  },
  "Handful of almonds & green apple": {
    mr: "मूठभर बदाम आणि हिरवे सफरचंद",
    hi: "मुट्ठी भर बादाम और हरा सेब"
  },
  "Baked white fish, quinoa & steamed broccoli": {
    mr: "भाजलेला पांढरा मासा, क्विनोआ आणि वाफवलेली ब्रोकोली",
    hi: "बेक्ड सफेद मछली, क्विनोआ और उबली हुई ब्रोकली"
  },
  "Protein smoothie with oats, whey protein, berries & chia seeds": {
    mr: "ओट्स, व्हे प्रोटीन, बेरीज आणि चिया सीड्सची प्रोटीन स्मूदी",
    hi: "ओट्स, व्हे प्रोटीन, बेरीज़ और चिया सीड्स के साथ प्रोटीन स्मूदी"
  },
  "Cottage cheese with sliced pineapple": {
    mr: "पनीर (कॉटेज चीज) आणि अननसाचे काप",
    hi: "कटे हुए अनानास के साथ पनीर (कॉटेज चीज़)"
  },
  "Lean ground beef bowl with Jasmine rice & bell peppers": {
    mr: "जॅस्मिन राइस आणि सिमला मिरचीसह लीन मीट बाऊल",
    hi: "जैस्मिन राइस और शिमला मिर्च के साथ लीन ग्राउंड मीट बाउल"
  },
  "Rice cakes with peanut butter & sliced banana": {
    mr: "राइस केक, पीनट बटर आणि केळीचे काप",
    hi: "पीनट बटर और कटे हुए केले के साथ राइस केक"
  },
  "Turkey breast, roasted red potatoes & green beans": {
    mr: "टर्की ब्रेस्ट, भाजलेले लाल बटाटे आणि हिरव्या शेंगा",
    hi: "टर्की ब्रेस्ट, भुने हुए लाल आलू और हरी फलियां"
  },
  "Avocado toast with poached eggs & fresh fruit": {
    mr: "पोच्ड अंडी आणि ताज्या फळांसह अ‍ॅव्होकॅडो टोस्ट",
    hi: "पोच्ड अंडे और ताजे फलों के साथ एवोकाडो टोस्ट"
  },
  "Mixed berries & a handful of walnuts": {
    mr: "मिक्स बेरीज आणि मूठभर अक्रोड",
    hi: "मिक्स बेरीज़ और मुट्ठी भर अखरोट"
  },
  "Mediterranean bowl with chickpeas, grilled chicken & feta": {
    mr: "चणे, ग्रिल्ड चिकन आणि फेटा चीजसह मेडिटेरेनियन बाऊल",
    hi: "छोले, ग्रिल्ड चिकन और फेटा चीज़ के साथ मेडिटेरेनियन बाउल"
  },
  "Fruit smoothie or granola bar": {
    mr: "फ्रूट स्मूदी किंवा ग्रॅनोला बार",
    hi: "फ्रूट स्मूदी या ग्रेनोला बार"
  },
  "Grilled salmon, wild rice & mixed salad": {
    mr: "ग्रिल्ड सॅल्मन, वाइल्ड राइस आणि मिक्स सॅलड",
    hi: "ग्रिल्ड सैल्मन, वाइल्ड राइस और मिक्स सलाद"
  },

  // Days of week (progress.py)
  "Mon": { mr: "सोम", hi: "सोम" },
  "Tue": { mr: "मंगळ", hi: "मंगल" },
  "Wed": { mr: "बुध", hi: "बुध" },
  "Thu": { mr: "गुरु", hi: "गुरु" },
  "Fri": { mr: "शुक्र", hi: "शुक्र" },
  "Sat": { mr: "शनि", hi: "शनि" },
  "Sun": { mr: "रवि", hi: "रवि" },

  // Dashboard AI Recommendations (progress.py)
  "Maintain a 400 kcal caloric deficit while targeting 30 mins of daily HIIT.": {
    mr: "दररोज ३० मिनिटे HIIT व्यायाम करून ४०० कॅलरी कमी ठेवण्याचे लक्ष्य ठेवा.",
    hi: "रोज़ाना 30 मिनट HIIT व्यायाम करते हुए 400 कैलोरी की कमी बनाए रखें।"
  },
  "Form alert: Keep knees tracking in-line with toes during burpees and squats.": {
    mr: "स्थिती सूचना: बर्पी आणि स्क्वॅट्स करताना गुडघे पायाच्या बोटांच्या रेषेत ठेवा.",
    hi: "फॉर्म अलर्ट: बर्पी और स्क्वाट के दौरान घुटनों को पंजों की सीध में रखें।"
  },
  "Water goal tip: Drink 500ml water 30 mins before every cardio workout.": {
    mr: "पाणी टीप: प्रत्येक कार्डिओ व्यायामाच्या ३० मिनिटे आधी ५०० मिली पाणी प्या.",
    hi: "पानी टिप: हर कार्डियो वर्कआउट से 30 मिनट पहले 500 मिली पानी पिएं।"
  },
  "Target progressive weight resistance on upper body push-ups and squats.": {
    mr: "पुश-अप्स आणि स्क्वॅट्समध्ये हळूहळू वजन आणि प्रतिकार वाढवण्यावर लक्ष द्या.",
    hi: "अपर बॉडी पुश-अप्स और स्क्वाट्स में धीरे-धीरे वजन प्रतिरोध बढ़ाएं।"
  },
  "Form alert: Focus on slow 3-second eccentric down-phases to maximize muscle hypertrophy.": {
    mr: "स्थिती सूचना: स्नायूंच्या वाढीसाठी खाली जाताना हळू ३-सेकंद नियंत्रण ठेवा.",
    hi: "फॉर्म अलर्ट: मांसपेशियों की वृद्धि के लिए 3 सेकंड के धीमे नियंत्रण के साथ नीचे जाएं।"
  },
  "Aim for 1.8g protein per kg of bodyweight to accelerate weight recovery.": {
    mr: "वजन वाढीसाठी शरीराच्या वजनानुसार प्रति किलो १.८ ग्रॅम प्रोटीन घ्या.",
    hi: "तेजी से वजन बढ़ाने के लिए प्रति किलोग्राम वजन पर 1.8 ग्राम प्रोटीन का लक्ष्य रखें।"
  },
  "Maintain strict joint alignment: keep elbows pinned during bicep curls.": {
    mr: "सांध्यांची योग्य रेषा ठेवा: बायसेप कर्ल करताना कोपर शरीराजवळ स्थिर ठेवा.",
    hi: "जोड़ों का सही संरेखण रखें: बाइसेप कर्ल के दौरान कोहनी को शरीर से सटा कर रखें।"
  },
  "Form score analysis: Your squat form score is 92%. Aim to deepen hip flex by 5 degrees.": {
    mr: "फॉर्म विश्लेषण: तुमचा स्क्वॅट स्कोर ९२% आहे. कमर आणखी ५ अंश खाली आणण्याचा प्रयत्न करा.",
    hi: "फॉर्म विश्लेषण: आपका स्क्वाट फॉर्म स्कोर 92% है। कूल्हों को 5 डिग्री और गहरा मोड़ने का प्रयास करें।"
  },
  "Sleep recommendation: Ensure at least 8 hours of continuous sleep for optimal growth hormone release.": {
    mr: "झोप सल्ला: स्नायूंच्या वाढीसाठी दररोज किमान ८ तास सलग झोप घ्या.",
    hi: "नींद की सलाह: सर्वोत्तम ग्रोथ हार्मोन स्राव के लिए कम से कम 8 घंटे की निरंतर नींद लें।"
  },
  "Consistency is key! Aim to complete 4 sessions this week to build your workout streak.": {
    mr: "सातत्य महत्त्वाचे आहे! या आठवड्यात ४ सत्रे पूर्ण करून तुमची स्ट्रीक वाढवा.",
    hi: "निरंतरता मुख्य है! अपनी स्ट्रीक बनाने के लिए इस सप्ताह 4 सत्र पूरे करें।"
  },
  "Form tip: Engage core muscles during all upper and lower body movements.": {
    mr: "फॉर्म टीप: शरीराच्या वरच्या आणि खालच्या सर्व व्यायामांमध्ये पोटाचे स्नायू घट्ट ठेवा.",
    hi: "फॉर्म टिप: ऊपरी और निचले शरीर की सभी गतिविधियों में कोर मांसपेशियों को कसकर रखें।"
  },
  "Keep hydration level high to maintain peak neuromuscular coordination.": {
    mr: "उत्कृष्ट स्नायू समन्वयासाठी शरीरातील पाण्याचे प्रमाण नेहमी पुरेसे ठेवा.",
    hi: "बेहतर न्यूरोमस्कुलर समन्वय के लिए शरीर में पानी का स्तर उच्च बनाए रखें।"
  },

  // Workout Detail Exercise Instructions & Mistakes (workouts.py)
  "Keep hands shoulder-width apart, lower chest until elbows reach 90 degrees, press up explosively.": {
    mr: "हात खांद्यांच्या रुंदीइतके ठेवा, कोपर ९० अंशात येईपर्यंत छाती खाली आणा आणि वेगाने वर ढकला.",
    hi: "हाथों को कंधों की चौड़ाई के बराबर रखें, कोहनी 90 डिग्री होने तक छाती नीचे लाएं और तेजी से ऊपर धकेलें।"
  },
  "Flaring elbows outward, sagging lower back, partial depth.": {
    mr: "कोपर बाहेर पसरणे, कंबर खाली झुकणे, अपूर्ण खोली.",
    hi: "कोहनी बाहर की ओर फैलना, कमर का नीचे झुकना, अधूरी गहराई।"
  },
  "Pin elbows to ribs, curl palms upward with controlled eccentric lower.": {
    mr: "कोपर छातीजवळ स्थिर ठेवा, तळवे वर वळवा आणि हळुवार खाली आणा.",
    hi: "कोहनी को पसलियों से सटा कर रखें, हथेलियों को ऊपर कर्ल करें और धीरे से नीचे लाएं।"
  },
  "Swinging hips for momentum, incomplete elbow extension.": {
    mr: "वेगासाठी कमर हलवणे, कोपर पूर्ण सरळ न करणे.",
    hi: "गति के लिए कूल्हों को झुलाना, कोहनी को पूरा न खोलना।"
  },
  "Maintain neutral grip with thumbs facing up throughout motion.": {
    mr: "संपूर्ण हालचालीदरम्यान अंगठे वरच्या दिशेने ठेवून तटस्थ पकड कायम ठेवा.",
    hi: "पूरी गति के दौरान अंगूठे ऊपर की ओर रखते हुए न्यूट्रल ग्रिप बनाए रखें।"
  },
  "Shoulder shrugging, rushing the movement.": {
    mr: "खांदे उडवणे, घाईघाईने हालचाल करणे.",
    hi: "कंधों को उचकाना, गति में जल्दबाजी करना।"
  },
  "Press weights overhead directly inline with ears without arching back.": {
    mr: "पाठ न वाकवता कानांच्या रेषेत थेट डोक्यावर वजन वर ढकला.",
    hi: "पीठ को मोड़े बिना कानों की सीध में सीधे सिर के ऊपर वजन दबाएं।"
  },
  "Excessive lumbar spine arching, partial range overhead.": {
    mr: "खालची पाठ जास्त वाकवणे, हात पूर्ण वर न नेणे.",
    hi: "निचली पीठ को अत्यधिक मोड़ना, सिर के ऊपर अधूरा विस्तार।"
  },
  "Lower hips vertically keeping shoulders back until upper arms are parallel to floor.": {
    mr: "खांदे मागे ठेवून हात जमिनीला समांतर येईपर्यंत कमर सरळ खाली आणा.",
    hi: "कंधों को पीछे रखते हुए ऊपरी बांहों के फर्श के समानांतर होने तक कूल्हों को सीधा नीचे लाएं।"
  },
  "Slouching shoulders forward, shallow dip.": {
    mr: "खांदे पुढे झुकणे, कमी खोलीचा डिप.",
    hi: "कंधों का आगे झुकना, कम गहराई वाला डिप।"
  },
  "Hinge hips backward, keep knees inline with toes, descend below 90 degree knee flex.": {
    mr: "कमर मागे न्या, गुडघे पायाच्या बोटांच्या रेषेत ठेवा आणि ९० अंशाखाली खाली बसा.",
    hi: "कूल्हों को पीछे की ओर मोड़ें, घुटनों को पंजों की सीध में रखें और 90 डिग्री से नीचे बैठें।"
  },
  "Knee valgus collapse, lifting heels off floor.": {
    mr: "गुडघे आत झुकणे, टाचा जमिनीवरून उचलणे.",
    hi: "घुटनों का अंदर की ओर झुकना, एड़ियों का फर्श से उठना।"
  },
  "Step forward into a clean 90-degree bend on both knees, drive through front heel.": {
    mr: "एक पाऊल पुढे टाकून दोन्ही गुडघे ९० अंशात वाकवा आणि पुढच्या टाचेवर जोर देऊन वर या.",
    hi: "आगे कदम बढ़ाकर दोनों घुटनों को 90 डिग्री पर मोड़ें और अगली एड़ी से जोर लगाकर ऊपर आएं।"
  },
  "Front knee driving past toes, torso leaning forward.": {
    mr: "पुढचा गुडघा बोटांच्या पुढे जाणे, शरीर पुढे झुकणे.",
    hi: "आगे वाला घुटना पंजों से आगे जाना, धड़ का आगे झुकना।"
  },
  "Lie flat, raise legs straight to 90 degrees, lower slowly without touching ground.": {
    mr: "सरळ झोपा, पाय ९० अंशापर्यंत सरळ वर उचला आणि जमिनीला स्पर्श न करता हळू खाली आणा.",
    hi: "सीधे लेटें, पैरों को 90 डिग्री तक सीधा उठाएं और जमीन को छुए बिना धीरे से नीचे लाएं।"
  },
  "Arching lower back off the floor.": {
    mr: "खालची पाठ जमिनीवरून उचलणे.",
    hi: "निचली पीठ को फर्श से ऊपर उठाना।"
  },
  "Hold straight rigid plank position for 60 seconds.": {
    mr: "६० सेकंदांसाठी सरळ आणि स्थिर प्लँक स्थिती धरून ठेवा.",
    hi: "60 सेकंड के लिए सीधी और स्थिर प्लैंक स्थिति बनाए रखें।"
  },
  "Sagging hips, piking hips upward.": {
    mr: "कमर खाली झुकणे, कमर खूप वर उचलणे.",
    hi: "कूल्हों का नीचे झुकना, कूल्हों को बहुत ऊपर उठाना।"
  },
  "Full depth push-ups with locked core.": { mr: "पोट घट्ट ठेवून पूर्ण खोलीचे पुश-अप्स.", hi: "कोर को कसकर पूर्ण गहराई वाले पुश-अप्स।" },
  "Bent hips.": { mr: "वाकलेली कमर.", hi: "मुड़े हुए कूल्हे।" },
  "Overhead extension.": { mr: "डोक्यावर पूर्ण हात सरळ करणे.", hi: "सिर के ऊपर पूरा विस्तार।" },
  "Arching back.": { mr: "पाठ वाकवणे.", hi: "पीठ मोड़ना।" },
  "Strict bicep curls.": { mr: "नियंत्रित आणि अचूक बायसेप कर्ल.", hi: "नियंत्रित और सटीक बाइसेप कर्ल।" },
  "Swinging.": { mr: "शरीर हलवणे.", hi: "शरीर को झुलाना।" },
  "Raise arms sideways to shoulder height.": { mr: "हात बाजूने खांद्याच्या उंचीपर्यंत उचला.", hi: "बांहों को बगल से कंधे की ऊंचाई तक उठाएं।" },
  "Shrugging neck.": { mr: "मान किंवा खांदे उडवणे.", hi: "गर्दन या कंधे उचकाना।" },
  "Jump feet wide while overhead clapping.": { mr: "पाय रुंद पसरवून उडी मारा आणि डोक्यावर टाळी वाजवा.", hi: "पैरों को चौड़ा फैलाकर कूदें और सिर के ऊपर ताली बजाएं।" },
  "Sluggish arms.": { mr: "हातांची मंद हालचाल.", hi: "बांहों की सुस्त गति।" },
  "Squat down, kick back to plank, push-up, jump up explosively.": { mr: "खाली बसा, पाय मागे नेऊन प्लँक करा, पुश-अप करा आणि उडी मारून उभे रहा.", hi: "नीचे बैठें, प्लैंक में जाएं, पुश-अप करें और तेजी से ऊपर कूदें।" },
  "Skipping push-up.": { mr: "पुश-अप वगळणे.", hi: "पुश-अप छोड़ देना।" },
  "Drive knees rapidly to chest in plank stance.": { mr: "प्लँक स्थितीत गुडघे वेगाने छातीजवळ आणा.", hi: "प्लैंक स्थिति में घुटनों को तेजी से छाती के पास लाएं।" },
  "Bouncing hips up.": { mr: "कमर वर उसळणे.", hi: "कूल्हों को ऊपर उछालना।" },
  "Fast tempo bodyweight squats.": { mr: "वेगवान बॉडीवेट स्क्वॅट्स.", hi: "तेज गति वाले बॉडीवेट स्क्वाट्स।" },
  "Shallow depth.": { mr: "कमी खोली.", hi: "कम गहराई।" },
  "Contract abs to lift shoulder blades off ground.": { mr: "पोटावर ताण देऊन खांदे जमिनीवरून उचला.", hi: "पेट को कसकर कंधों को जमीन से ऊपर उठाएं।" },
  "Pulling on neck.": { mr: "मानेवर ताण देऊन खेचणे.", hi: "गर्दन को खींचना।" },
  "Rhythmic full jumps.": { mr: "लयबद्ध पूर्ण उड्या.", hi: "लयबद्ध पूरी छलांग।" },
  "Landing hard.": { mr: "जोरात जमिनीवर पाऊल ठेवणे.", hi: "जमीन पर जोर से उतरना।" },
  "Rapid alternating knee drives.": { mr: "आलटून पालटून वेगाने गुडघे पुढे आणणे.", hi: "बारी-बारी से तेजी से घुटने आगे लाना।" },
  "Sagging back.": { mr: "पाठ खाली झुकणे.", hi: "पीठ का नीचे झुकना।" },
  "Alternating forward lunges.": { mr: "आलटून पालटून पुढील लंजेस.", hi: "बारी-बारी से आगे के लंजेस।" },
  "Knee touching floor hard.": { mr: "गुडघा जोरात जमिनीवर आदळणे.", hi: "घुटने का जमीन से जोर से टकराना।" },
  "Controlled leg raises.": { mr: "नियंत्रित लेग रेज.", hi: "नियंत्रित लेग रेज़।" },
  "Swinging legs.": { mr: "पाय जोरात हलवणे.", hi: "पैरों को झुलाना।" },
  "Full sit-up contracting abdominals.": { mr: "पोटाचे स्नायू आकुंचित करून पूर्ण सिट-अप करा.", hi: "पेट की मांसपेशियों को कसते हुए पूरा सिट-अप करें।" },
  "Using arm momentum.": { mr: "हातांच्या वेगाची मदत घेणे.", hi: "बांहों के झटके का उपयोग करना।" },
  "Focus squeeze at top of movement.": { mr: "वर आल्यावर पोटावर ताण देण्यावर लक्ष द्या.", hi: "ऊपर आने पर एब्स को कसने पर ध्यान दें।" },
  "Yanking head.": { mr: "डोके झटक्याने ओढणे.", hi: "सिर को झटके से खींचना।" },
  "Smooth vertical raise.": { mr: "हळुवार सरळ वर उचलणे.", hi: "आराम से सीधा ऊपर उठाना।" },
  "Bending knees.": { mr: "गुडघे वाकवणे.", hi: "घुटने मोड़ना।" },
  "Hold rigid plank position for 45s.": { mr: "४५ सेकंद स्थिर प्लँक स्थिती राखा.", hi: "45 सेकंड तक स्थिर प्लैंक स्थिति बनाए रखें।" },
  "Dropping head.": { mr: "डोके खाली लटकणे.", hi: "सिर का नीचे लटकना।" },
  "Squeeze chest at peak contraction.": { mr: "वरच्या स्थितीत छातीचे स्नायू घट्ट करा.", hi: "शीर्ष पर छाती की मांसपेशियों को कसें।" },
  "Partial depth.": { mr: "अपूर्ण खोली.", hi: "अधूरी गहराई।" },
  "Vertical dip focusing on tricep stretch.": { mr: "ट्रायसेप्सवर ताण देत सरळ खाली डिप करा.", hi: "ट्राइसेप्स खिंचाव पर ध्यान देते हुए सीधा डिप करें।" },
  "Leaning too far forward.": { mr: "पुढे खूप झुकणे.", hi: "बहुत अधिक आगे झुकना।" },
  "Overhead extension with strict form.": { mr: "योग्य स्थितीत डोक्यावर वजन वर ढकला.", hi: "सही फॉर्म के साथ सिर के ऊपर वजन उठाएं।" },
  "Using leg drive.": { mr: "पायांचा धक्का वापरणे.", hi: "पैरों की मदद से धक्का देना।" },
  "Hold strong plank for 60s.": { mr: "६० सेकंद मजबूत प्लँक धरा.", hi: "60 सेकंड तक मजबूत प्लैंक बनाए रखें।" },
  "Arching spine.": { mr: "पाठीचा कणा वाकवणे.", hi: "रीढ़ को मोड़ना।" },
  "Supinated curling motion.": { mr: "तळवे वर ठेवून कर्लिंग हालचाल.", hi: "हथेली ऊपर रखकर कर्लिंग गति।" },
  "Elbows moving forward.": { mr: "कोपर पुढे सरकणे.", hi: "कोहनी का आगे बढ़ना।" },
  "Neutral grip curling.": { mr: "तटस्थ पकडीसह कर्लिंग.", hi: "न्यूट्रल ग्रिप के साथ कर्लिंग।" },
  "Wrist curling.": { mr: "मनगट वाकवणे.", hi: "कलाई को मोड़ना।" },
  "Control the descent.": { mr: "खाली आणताना नियंत्रण ठेवा.", hi: "नीचे लाते समय गति को नियंत्रित करें।" },
  "Swinging waist.": { mr: "कमर हलवणे.", hi: "कमर को झुलाना।" },
  "Keep posture level.": { mr: "शरीराची पातळी समतल ठेवा.", hi: "शरीर की स्थिति समतल रखें।" },
  "Raising hips.": { mr: "कमर वर उचलणे.", hi: "कूल्हों को ऊपर उठाना।" },
  "Press overhead under full control.": { mr: "पूर्ण नियंत्रणाखाली डोक्यावर वर ढकला.", hi: "पूर्ण नियंत्रण में सिर के ऊपर दबाएं।" },
  "Arching back." : { mr: "पाठ वाकवणे.", hi: "पीठ मोड़ना।" },
  "Strict lateral arm elevation.": { mr: "नियंत्रित बाजूने हात वर उचलणे.", hi: "सटीक बगल से हाथ उठाना।" },
  "Shrugging shoulders.": { mr: "खांदे उडवणे.", hi: "कंधों को उचकाना।" },
  "Standard shoulder-width push-ups.": { mr: "खांद्यांच्या रुंदीएवढे सामान्य पुश-अप्स.", hi: "कंधों की चौड़ाई के बराबर सामान्य पुश-अप्स।" },
  "Bodyweight squats focusing on depth.": { mr: "खोलीवर लक्ष देऊन बॉडीवेट स्क्वॅट्स.", hi: "गहराई पर ध्यान केंद्रित करते हुए बॉडीवेट स्क्वाट्स।" },
  "Knees inward.": { mr: "गुडघे आत झुकणे.", hi: "घुटनों का अंदर की ओर जाना।" },
  "Modified or regular push-ups.": { mr: "सोपे किंवा नियमित पुश-अप्स.", hi: "आसान या नियमित पुश-अप्स।" },
  "Sagging torso.": { mr: "शरीर खाली झुकणे.", hi: "धड़ का नीचे झुकना।" },
  "Controlled forward stepping lunges.": { mr: "नियंत्रित पुढील लंजेस.", hi: "नियंत्रित आगे बढ़ने वाले लंजेस।" },
  "Torso collapse.": { mr: "शरीर पुढे पडणे.", hi: "धड़ का आगे गिरना।" },
  "Light dumbbell or band curls.": { mr: "हलके डंबेल किंवा बँड कर्ल.", hi: "हल्के डम्बल या बैंड कर्ल।" },
  "Swinging elbows.": { mr: "कोपर हलवणे.", hi: "कोहनी को झुलाना।" },
  "30-second plank hold.": { mr: "३० सेकंदांचा प्लँक होल्ड.", hi: "30 सेकंड का प्लैंक होल्ड।" },
  "Piking hips.": { mr: "कमर वर उचलणे.", hi: "कूल्हों को ऊपर उठाना।" },
  "Light warm-up jumping jacks.": { mr: "हलका वॉर्म-अप जंपिंग जॅक.", hi: "हल्का वार्म-अप जंपिंग जैक।" },
  "Incomplete arm range.": { mr: "हातांची अपूर्ण हालचाल.", hi: "बांहों की अधूरी गति।" },
  "Standard air squats.": { mr: "सामान्य एअर स्क्वॅट्स.", hi: "सामान्य एयर स्क्वाट्स।" },
  "Heels lifting.": { mr: "टाचा वर उचलणे.", hi: "एड़ियों का उठना।" },
  "Strict form push-ups.": { mr: "योग्य स्थितीतील पुश-अप्स.", hi: "सही फॉर्म वाले पुश-अप्स।" },
  "Incomplete depth.": { mr: "अपूर्ण खोली.", hi: "अधूरी गहराई।" },
  "Controlled abdominal crunch.": { mr: "नियंत्रित पोटाचा क्रंच.", hi: "नियंत्रित एब क्रंच।" },
  "Straining neck.": { mr: "मानेवर ताण येणे.", hi: "गर्दन पर खिंचाव।" },
  "Controlled bodyweight burpees.": { mr: "नियंत्रित बॉडीवेट बर्पीज.", hi: "नियंत्रित बॉडीवेट बर्पीज़।" },
  "Slouching back.": { mr: "पाठ झुकणे.", hi: "पीठ का झुकना।" },
  "Alternating leg lunges.": { mr: "आलटून पालटून पायांचे लंजेस.", hi: "बारी-बारी से पैरों के लंजेस।" },
  "Knee over toe.": { mr: "गुडघा बोटांच्या पुढे जाणे.", hi: "घुटने का पंजे से आगे जाना।" },
  "Steady knee drives.": { mr: "स्थिर गतीने गुडघे पुढे आणणे.", hi: "स्थिर गति से घुटने चलाना।" },
  "Bouncing.": { mr: "उसळणे.", hi: "उछलना।" },
  "Smooth sit-up movement.": { mr: "सहज सिट-अप हालचाल.", hi: "सुचारू सिट-अप गति।" },
  "Swinging arms.": { mr: "हात हलवणे.", hi: "बांहों को झुलाना।" },

  // Exercise Card Data Instructions (exerciseData.js - 3D Guide & Replay Modal)
  "Keep your body straight": { mr: "तुमचे शरीर सरळ ठेवा", hi: "अपना शरीर सीधा रखें" },
  "Lower your chest toward the floor": { mr: "तुमची छाती जमिनीच्या दिशेने खाली आणा", hi: "अपनी छाती को फर्श की ओर नीचे लाएं" },
  "Keep your elbows controlled": { mr: "तुमचे कोपर नियंत्रित ठेवा", hi: "अपनी कोहनी को नियंत्रित रखें" },
  "Push through your hands": { mr: "हातांच्या सहाय्याने वर ढकला", hi: "हाथों से जोर लगाकर ऊपर धकेलें" },
  "Return to the starting position": { mr: "सुरुवातीच्या स्थितीत परत या", hi: "शुरुआती स्थिति में वापस आएं" },
  "Keep your back straight": { mr: "तुमची पाठ सरळ ठेवा", hi: "अपनी पीठ सीधी रखें" },
  "Push your hips back": { mr: "तुमची कमर मागे ढकला", hi: "अपने कूल्हों को पीछे धकेलें" },
  "Go down until your thighs are parallel": { mr: "मांड्या जमिनीला समांतर येईपर्यंत खाली जा", hi: "जांघों के समानांतर होने तक नीचे जाएं" },
  "Keep your knees aligned with your toes": { mr: "गुडघे पायाच्या बोटांच्या रेषेत ठेवा", hi: "अपने घुटनों को पंजों की सीध में रखें" },
  "Keep your torso upright": { mr: "तुमचे शरीर वरच्या बाजूला सरळ ठेवा", hi: "अपने धड़ को सीधा रखें" },
  "Step forward with one leg": { mr: "एका पायाने पुढे पाऊल टाका", hi: "एक पैर से आगे कदम बढ़ाएं" },
  "Lower your hips until both knees are 90°": { mr: "दोन्ही गुडघे ९० अंशात येईपर्यंत कमर खाली आणा", hi: "दोनों घुटने 90° होने तक कूल्हों को नीचे लाएं" },
  "Keep your front knee aligned": { mr: "पुढचा गुडघा योग्य रेषेत ठेवा", hi: "अपने आगे के घुटने को सीध में रखें" },
  "Push back to the starting position": { mr: "सुरुवातीच्या स्थितीत परत या", hi: "शुरुआती स्थिति में वापस धकेलें" },
  "Keep your elbows close to your body": { mr: "कोपर शरीराच्या जवळ ठेवा", hi: "कोहनी को शरीर के करीब रखें" },
  "Curl the weights up": { mr: "वजन वरच्या दिशेने कर्ल करा", hi: "वजन को ऊपर की ओर कर्ल करें" },
  "Squeeze your biceps": { mr: "बायसेप्सवर ताण द्या", hi: "अपने बाइसेप्स को कसें" },
  "Lower the weights slowly": { mr: "वजन हळुवार खाली आणा", hi: "वजन को धीरे-धीरे नीचे लाएं" },
  "Fully extend your arms": { mr: "हात पूर्णपणे सरळ करा", hi: "अपनी बांहों को पूरा फैलाएं" },
  "Hold weights with palms facing in": { mr: "तळवे आतल्या बाजूला ठेवून वजन पकडा", hi: "हथेलियों को अंदर की ओर रखकर वजन पकड़ें" },
  "Curl up without rotating your hands": { mr: "हात न फिरवता वर कर्ल करा", hi: "हाथ घुमाए बिना ऊपर कर्ल करें" },
  "Squeeze your forearms": { mr: "फोरआर्म्स घट्ट करा", hi: "अपने फोरआर्म्स को कसें" },
  "Lower slowly": { mr: "हळुवार खाली आणा", hi: "धीरे-धीरे नीचे लाएं" },
  "Start with weights at shoulder level": { mr: "खांद्याच्या पातळीवर वजनासह सुरुवात करा", hi: "कंधे के स्तर पर वजन के साथ शुरू करें" },
  "Press up until arms are extended": { mr: "हात पूर्ण सरळ होईपर्यंत वर ढकला", hi: "बांहें सीधी होने तक ऊपर दबाएं" },
  "Keep your core tight": { mr: "तुमचे पोट घट्ट ठेवा", hi: "अपना कोर टाइट रखें" },
  "Lower with control": { mr: "नियंत्रणाने खाली आणा", hi: "नियंत्रण के साथ नीचे लाएं" },
  "Keep a slight bend in your elbows": { mr: "कोपरांमध्ये थोडासा वाक ठेवा", hi: "अपनी कोहनी में हल्का मोड़ रखें" },
  "Raise your arms to the side": { mr: "हात बाजूने वर उचला", hi: "अपनी बांहों को बगल से ऊपर उठाएं" },
  "Stop at shoulder height": { mr: "खांद्याच्या उंचीवर थांबा", hi: "कंधे की ऊंचाई पर रुकें" },
  "Keep your hands on the bench": { mr: "तुमचे हात बेंचवर ठेवा", hi: "अपने हाथ बेंच पर रखें" },
  "Lower your body by bending elbows": { mr: "कोपर वाकवून शरीर खाली आणा", hi: "कोहनी मोड़कर शरीर नीचे लाएं" },
  "Keep your back close to the bench": { mr: "तुमची पाठ बेंचच्या जवळ ठेवा", hi: "अपनी पीठ बेंच के करीब रखें" },
  "Push up to the starting position": { mr: "वर ढकलून सुरुवातीच्या स्थितीत या", hi: "ऊपर धकेलकर शुरुआती स्थिति में आएं" },
  "Don't flare your elbows": { mr: "कोपर बाहेर पसरवू नका", hi: "अपनी कोहनी बाहर न फैलाएं" },
  "Keep your body in a straight line": { mr: "तुमचे शरीर एका सरळ रेषेत ठेवा", hi: "अपने शरीर को एक सीधी रेखा में रखें" },
  "Engage your core": { mr: "पोटाचे स्नायू सक्रिय करा", hi: "अपने कोर को सक्रिय करें" },
  "Keep your elbows under shoulders": { mr: "कोपर खांद्यांच्या खाली ठेवा", hi: "कोहनी को कंधों के नीचे रखें" },
  "Hold the position": { mr: "स्थिती धरून ठेवा", hi: "स्थिति बनाए रखें" },
  "Breathe normally": { mr: "सामान्य श्वास घ्या", hi: "सामान्य रूप से सांस लें" },
  "Lie on your back with knees bent": { mr: "गुडघे वाकवून पाठीवर झोपा", hi: "घुटने मोड़कर पीठ के बल लेटें" },
  "Keep your feet flat": { mr: "पाय जमिनीवर सपाट ठेवा", hi: "पैरों को फर्श पर सपाट रखें" },
  "Lift your upper body": { mr: "शरीराचा वरचा भाग उचला", hi: "अपने ऊपरी शरीर को ऊपर उठाएं" },
  "Squeeze your abs": { mr: "पोटाचे स्नायू घट्ट करा", hi: "अपने एब्स को कसें" },
  "Keep your hands behind your head": { mr: "हात डोक्याच्या मागे ठेवा", hi: "अपने हाथ सिर के पीछे रखें" },
  "Lift your shoulders": { mr: "तुमचे खांदे वर उचला", hi: "अपने कंधे ऊपर उठाएं" },
  "Lie on your back": { mr: "पाठीवर झोपा", hi: "पीठ के बल लेटें" },
  "Keep your lower back on the floor": { mr: "खालची पाठ जमिनीवर चिकटवून ठेवा", hi: "निचली पीठ को फर्श पर रखें" },
  "Raise your legs slowly": { mr: "पाय हळुवार वर उचला", hi: "अपने पैरों को धीरे-धीरे ऊपर उठाएं" },
  "Stop at the top": { mr: "वरच्या स्थितीत थांबा", hi: "शीर्ष पर रुकें" },
  "Start with feet together": { mr: "पाय एकत्र ठेवून सुरुवात करा", hi: "पैरों को साथ रखकर शुरू करें" },
  "Jump while spreading your legs": { mr: "पाय पसरवून उडी मारा", hi: "पैर फैलाते हुए कूदें" },
  "Raise your arms overhead": { mr: "हात डोक्यावर वर उचला", hi: "बांहों को सिर के ऊपर उठाएं" },
  "Return to starting position": { mr: "सुरुवातीच्या स्थितीत परत या", hi: "शुरुआती स्थिति में वापस आएं" },
  "Keep a steady pace": { mr: "स्थिर वेग ठेवा", hi: "एक स्थिर गति बनाए रखें" },
  "Start in a high plank position": { mr: "हाय प्लँक स्थितीत सुरुवात करा", hi: "हाई प्लैंक स्थिति में शुरू करें" },
  "Bring one knee to your chest": { mr: "एक गुडघा छातीजवळ आणा", hi: "एक घुटना छाती के पास लाएं" },
  "Switch legs quickly": { mr: "पटकन पाय बदला", hi: "जल्दी से पैर बदलें" },
  "Maintain a steady rhythm": { mr: "स्थिर लय कायम ठेवा", hi: "एक स्थिर लय बनाए रखें" },
  "Start in a squat position": { mr: "स्क्वॅट स्थितीत सुरुवात करा", hi: "स्क्वाट स्थिति में शुरू करें" },
  "Place hands on the floor": { mr: "हात जमिनीवर ठेवा", hi: "हाथ फर्श पर रखें" },
  "Kick your feet back (plank)": { mr: "पाय मागे ढकलून प्लँक करा", hi: "पैरों को पीछे की ओर ले जाएं (प्लैंक)" },
  "Return feet forward": { mr: "पाय पुन्हा पुढे आणा", hi: "पैरों को वापस आगे लाएं" },
  "Jump up with arms overhead": { mr: "हात डोक्यावर नेऊन वर उडी मारा", hi: "हाथ ऊपर उठाकर उछलें" }
};
