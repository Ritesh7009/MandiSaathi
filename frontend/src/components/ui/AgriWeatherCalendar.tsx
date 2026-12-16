import React, { useState, useMemo } from 'react';
import {
  CloudSun,
  Drop,
  Wind,
  Thermometer,
  Plant,
  WarningCircle,
  CheckCircle,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';

interface CropStageConfig {
  nameEn: string;
  nameHi: string;
  namePa: string;
  minDas: number;
  maxDas: number;
  criticalActionEn: string;
  criticalActionHi: string;
  criticalActionPa: string;
  irrigationNeeded: boolean;
}

const CROP_STAGES: Record<string, CropStageConfig[]> = {
  WHEAT: [
    {
      nameEn: 'Germination & Seedling',
      nameHi: 'अंकुरण एवं प्रारंभिक वृद्धि',
      namePa: 'ਉੱਗਣ ਅਤੇ ਮੁੱਢਲਾ ਵਾਧਾ',
      minDas: 0,
      maxDas: 18,
      criticalActionEn: 'Maintain light soil moisture. Avoid crust formation on soil surface.',
      criticalActionHi: 'खेत में हल्की नमी बनाए रखें। जमीन पर पपड़ी न जमने दें।',
      criticalActionPa: 'ਖੇਤ ਵਿੱਚ ਹਲਕੀ ਨਮੀ ਰੱਖੋ। ਜ਼ਮੀਨ ਉੱਤੇ ਪੇਪੜੀ ਨਾ ਬਣਨ ਦਿਓ।',
      irrigationNeeded: false,
    },
    {
      nameEn: 'Crown Root Initiation (CRI)',
      nameHi: 'ताज मूल अवस्था (CRI)',
      namePa: 'ਤਾਜ ਜੜ੍ਹ ਅਵਸਥਾ (CRI)',
      minDas: 19,
      maxDas: 30,
      criticalActionEn: 'First irrigation is mandatory at 20–25 DAS. Broadcast 1/3 dose of Urea (35 kg/acre) before watering.',
      criticalActionHi: 'बुवाई के 20–25 दिन बाद पहली सिंचाई अति आवश्यक है। सिंचाई से पहले 1/3 यूरिया (35 किग्रा/एकड़) डालें।',
      criticalActionPa: 'ਬਿਜਾਈ ਤੋਂ 20–25 ਦਿਨ ਬਾਅਦ ਪਹਿਲਾ ਪਾਣੀ ਲਾਉਣਾ ਅਤਿ ਜ਼ਰੂਰੀ ਹੈ। ਪਾਣੀ ਤੋਂ ਪਹਿਲਾਂ 35 ਕਿਲੋ ਯੂਰੀਆ ਪਾਓ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Tillering Stage',
      nameHi: 'कल्ले फूटने की अवस्था',
      namePa: 'ਫੁਟਾਰਾ ਅਵਸਥਾ',
      minDas: 31,
      maxDas: 55,
      criticalActionEn: 'Second irrigation at 40–45 DAS. Apply balance nitrogen and scout leaves for yellow rust stripes.',
      criticalActionHi: '40–45 दिन पर दूसरी सिंचाई करें। बची हुई यूरिया दें और पत्तियों पर पीले रतुए की निगरानी करें।',
      criticalActionPa: '40–45 ਦਿਨਾਂ ਵਿੱਚ ਦੂਜਾ ਪਾਣੀ ਲਾਓ। ਪੀਲੀ ਕੁੰਗੀ ਦੇ ਲੱਛਣਾਂ ਦੀ ਜਾਂਚ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Jointing & Stem Elongation',
      nameHi: 'गांठ बनने की अवस्था',
      namePa: 'ਗੰਢਾਂ ਬਣਨ ਦੀ ਅਵਸਥਾ',
      minDas: 56,
      maxDas: 75,
      criticalActionEn: 'Third irrigation at 65–70 DAS. Spray Zinc Sulphate 0.5% + Urea 2% if deficiency appears.',
      criticalActionHi: '65–70 दिन पर तीसरी सिंचाई करें। जिंक की कमी दिखने पर 0.5% जिंक सल्फेट का छिड़काव करें।',
      criticalActionPa: '65–70 ਦਿਨਾਂ ਵਿੱਚ ਤੀਜਾ ਪਾਣੀ ਲਾਓ। ਜ਼ਿੰਕ ਸਲਫੇਟ ਦਾ ਛਿੜਕਾਅ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Flowering & Ear Emergence',
      nameHi: 'फूल व बाली निकलने की अवस्था',
      namePa: 'ਨਿਸਾਰਾ ਤੇ ਫੁੱਲ ਪੈਣ ਦੀ ਅਵਸਥਾ',
      minDas: 76,
      maxDas: 95,
      criticalActionEn: 'Fourth irrigation at 85–90 DAS. Avoid irrigating on windy days (>15 km/h) to prevent lodging.',
      criticalActionHi: '85–90 दिन पर चौथी सिंचाई करें। तेज हवा चलने पर सिंचाई न करें ताकि फसल गिरे नहीं।',
      criticalActionPa: '85–90 ਦਿਨਾਂ ਵਿੱਚ ਚੌਥਾ ਪਾਣੀ ਲਾਓ। ਤੇਜ਼ ਹਵਾ ਵੇਲੇ ਪਾਣੀ ਨਾ ਲਾਓ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Grain Filling (Milking & Dough)',
      nameHi: 'दाना भरने की अवस्था',
      namePa: 'ਦਾਣਾ ਭਰਨ ਦੀ ਅਵਸਥਾ',
      minDas: 96,
      maxDas: 115,
      criticalActionEn: 'Light final irrigation at milking stage (100–105 DAS) to protect grain weight against heat spikes.',
      criticalActionHi: 'दूधिया अवस्था में हल्का पानी दें ताकि दाने गर्मी से समय से पहले न सूखें।',
      criticalActionPa: 'ਦੁੱਧਾ ਅਵਸਥਾ ਵਿੱਚ ਹਲਕਾ ਪਾਣੀ ਲਾਓ ਤਾਂ ਜੋ ਦਾਣਾ ਪਤਲਾ ਨਾ ਰਹੇ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Maturity & Harvest',
      nameHi: 'परिपक्वता एवं कटाई',
      namePa: 'ਪੱਕਣ ਅਤੇ ਵਾਢੀ ਦੀ ਅਵਸਥਾ',
      minDas: 116,
      maxDas: 145,
      criticalActionEn: 'Stop irrigation 15 days before harvest. Harvest when grain moisture falls below 14% for safe storage.',
      criticalActionHi: 'कटाई से 15 दिन पहले सिंचाई बंद करें। नमी 14% से कम होने पर कटाई करें।',
      criticalActionPa: 'ਵਾਢੀ ਤੋਂ 15 ਦਿਨ ਪਹਿਲਾਂ ਪਾਣੀ ਬੰਦ ਕਰੋ। ਨਮੀ 14% ਤੋਂ ਘੱਟ ਹੋਣ ਤੇ ਵਾਢੀ ਕਰੋ।',
      irrigationNeeded: false,
    },
  ],
  PADDY: [
    {
      nameEn: 'Transplanting & Establishment',
      nameHi: 'रोपाई एवं जड़ जमाव',
      namePa: 'ਲੁਆਈ ਅਤੇ ਜੜ੍ਹ ਜੰਮਣਾ',
      minDas: 0,
      maxDas: 18,
      criticalActionEn: 'Maintain 2–3 cm shallow standing water for 14 days after transplanting for quick root establishment.',
      criticalActionHi: 'रोपाई के 14 दिन तक खेत में 2–3 सेमी हल्का पानी बनाए रखें ताकि पौधे जल्दी जड़ पकड़ें।',
      criticalActionPa: 'ਲੁਆਈ ਤੋਂ 14 ਦਿਨਾਂ ਤੱਕ ਖੇਤ ਵਿੱਚ 2–3 ਸੈਂਟੀਮੀਟਰ ਪਾਣੀ ਖੜ੍ਹਾ ਰੱਖੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Active Tillering',
      nameHi: 'कल्ले फूटने की अवस्था',
      namePa: 'ਫੁਟਾਰਾ ਅਵਸਥਾ',
      minDas: 19,
      maxDas: 45,
      criticalActionEn: 'Adopt alternate wetting & drying (AWD). Apply second Urea split at 21 DAT and monitor for leaf folder.',
      criticalActionHi: '21 दिन बाद यूरिया की दूसरी किस्त दें। पानी सूखने के 2 दिन बाद दोबारा सिंचाई करें।',
      criticalActionPa: '21 ਦਿਨਾਂ ਬਾਅਦ ਯੂਰੀਆ ਦੀ ਦੂਜੀ ਕਿਸ਼ਤ ਪਾਓ ਅਤੇ ਪੱਤਾ ਲਪੇਟ ਸੁੰਡੀ ਦੀ ਜਾਂਚ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Panicle Initiation & Booting',
      nameHi: 'बाली बनना व गभोट अवस्था',
      namePa: 'ਗੋਭ ਅਤੇ ਨਿਸਾਰਾ ਅਵਸਥਾ',
      minDas: 46,
      maxDas: 75,
      criticalActionEn: 'Critical moisture phase: never allow cracks in paddy soil. Scout for brown plant hopper (BPH) at plant base.',
      criticalActionHi: 'खेत में नमी बनाए रखें और पौधे के निचले भाग में भूरे फुदके (BPH) की जांच करें।',
      criticalActionPa: 'ਖੇਤ ਵਿੱਚ ਨਮੀ ਕਾਇਮ ਰੱਖੋ ਅਤੇ ਭੂਰੇ ਟਿੱਡੇ (BPH) ਦੀ ਨਿਗਰਾਨੀ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Flowering & Grain Ripening',
      nameHi: 'फूल व दाना पकना',
      namePa: 'ਫੁੱਲ ਅਤੇ ਦਾਣਾ ਪੱਕਣਾ',
      minDas: 76,
      maxDas: 115,
      criticalActionEn: 'Drain standing water 12–15 days before harvest for uniform golden ripening and combine access.',
      criticalActionHi: 'कटाई से 12–15 दिन पहले खेत से पानी निकाल दें ताकि फसल एक साथ पके।',
      criticalActionPa: 'ਵਾਢੀ ਤੋਂ 15 ਦਿਨ ਪਹਿਲਾਂ ਖੇਤ ਵਿੱਚੋਂ ਪਾਣੀ ਕੱਢ ਦਿਓ।',
      irrigationNeeded: false,
    },
  ],
  MUSTARD: [
    {
      nameEn: 'Emergence & Thinning',
      nameHi: 'अंकुरण एवं विरलीकरण',
      namePa: 'ਉੱਗਣ ਅਤੇ ਵਿਰਲਾ ਕਰਨਾ',
      minDas: 0,
      maxDas: 25,
      criticalActionEn: 'Perform thinning at 15–20 DAS maintaining 10–15 cm plant spacing to ensure sturdy branches.',
      criticalActionHi: '15–20 दिन पर घने पौधे निकालकर 10–15 सेमी की दूरी रखें जिससे शाखाएं मजबूत बनें।',
      criticalActionPa: '15–20 ਦਿਨਾਂ ਤੇ ਪੌਦੇ ਵਿਰਲੇ ਕਰਕੇ 10–15 ਸੈਂਟੀਮੀਟਰ ਫ਼ਾਸਲਾ ਰੱਖੋ।',
      irrigationNeeded: false,
    },
    {
      nameEn: 'Pre-Flowering & Branching',
      nameHi: 'शाखाएं व कली बनना',
      namePa: 'ਸ਼ਾਖਾਂ ਅਤੇ ਫੁੱਲ ਪੈਣ ਤੋਂ ਪਹਿਲਾਂ',
      minDas: 26,
      maxDas: 55,
      criticalActionEn: 'First irrigation at 30–35 DAS boosts branching. Monitor undersides of leaves for painted bug & aphids.',
      criticalActionHi: '30–35 दिन पर पहली सिंचाई करें और माहू (चेपा) के प्रकोप पर नजर रखें।',
      criticalActionPa: '30–35 ਦਿਨਾਂ ਵਿੱਚ ਪਹਿਲਾ ਪਾਣੀ ਲਾਓ ਅਤੇ ਚੇਪੇ ਦੀ ਜਾਂਚ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Pod Formation & Seed Filling',
      nameHi: 'फलियाँ व दाना बनना',
      namePa: 'ਫਲੀਆਂ ਅਤੇ ਦਾਣਾ ਭਰਨਾ',
      minDas: 56,
      maxDas: 95,
      criticalActionEn: 'Second irrigation at pod-filling (65–70 DAS) protects oil content and shields crop from light frost.',
      criticalActionHi: '65–70 दिन पर फलियाँ बनते समय दूसरी सिंचाई करें; इससे तेल की मात्रा व पाले से सुरक्षा बढ़ती है।',
      criticalActionPa: '65–70 ਦਿਨਾਂ ਵਿੱਚ ਦੂਜਾ ਪਾਣੀ ਲਾਓ ਤਾਂ ਜੋ ਦਾਣਾ ਮੋਟਾ ਬਣੇ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Physiological Maturity',
      nameHi: 'परिपक्वता एवं कटाई',
      namePa: 'ਪੱਕਣ ਅਤੇ ਵਾਢੀ',
      minDas: 96,
      maxDas: 130,
      criticalActionEn: 'Harvest in early morning when 75% siliquae turn yellow to avoid pod shattering losses.',
      criticalActionHi: 'जब 75% फलियाँ पीली पड़ जाएं तो सुबह के समय कटाई करें ताकि दाने झड़ें नहीं।',
      criticalActionPa: '75% ਫਲੀਆਂ ਪੀਲੀਆਂ ਹੋਣ ਤੇ ਸਵੇਰੇ ਵਾਢੀ ਕਰੋ ਤਾਂ ਜੋ ਦਾਣੇ ਨਾ ਕਿਰਨ।',
      irrigationNeeded: false,
    },
  ],
  COTTON: [
    {
      nameEn: 'Seedling & Early Growth',
      nameHi: 'अंकुरण एवं शुरुआती बढ़वार',
      namePa: 'ਉੱਗਣ ਅਤੇ ਮੁੱਢਲਾ ਵਾਧਾ',
      minDas: 0,
      maxDas: 35,
      criticalActionEn: 'Keep field weed-free for the first 40 days. Delay first irrigation until 35–40 DAS for deeper roots.',
      criticalActionHi: 'शुरुआती 40 दिन खेत खरपतवार मुक्त रखें। पहली सिंचाई 35–40 दिन पर करें ताकि जड़ें गहरी जाएं।',
      criticalActionPa: 'ਪਹਿਲੇ 40 ਦਿਨ ਨਦੀਨਾਂ ਦੀ ਰੋਕਥਾਮ ਕਰੋ ਅਤੇ ਪਹਿਲਾ ਪਾਣੀ 35–40 ਦਿਨਾਂ ਤੇ ਲਾਓ।',
      irrigationNeeded: false,
    },
    {
      nameEn: 'Square & Flowering Phase',
      nameHi: 'डोडी व फूल आने की अवस्था',
      namePa: 'ਡੋਡੀ ਅਤੇ ਫੁੱਲ ਅਵਸਥਾ',
      minDas: 36,
      maxDas: 90,
      criticalActionEn: 'Install pheromone traps (5/acre) for pink bollworm monitoring. Ensure uniform irrigation to prevent square drop.',
      criticalActionHi: 'गुलाबी सुंडी की निगरानी के लिए 5 फेरोमोन ट्रैप/एकड़ लगाएं और नियमित सिंचाई करें।',
      criticalActionPa: 'ਗੁਲਾਬੀ ਸੁੰਡੀ ਦੀ ਨਿਗਰਾਨੀ ਲਈ 5 ਫੈਰੋਮੋਨ ਟਰੈਪ ਪ੍ਰਤੀ ਏਕੜ ਲਗਾਓ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Boll Development & Picking',
      nameHi: 'टिंडे बनना व चुनाई',
      namePa: 'ਟਿੰਡੇ ਬਣਨਾ ਅਤੇ ਚੁਗਾਈ',
      minDas: 91,
      maxDas: 165,
      criticalActionEn: 'Pick clean, dry cotton bolls in late morning after dew evaporates to fetch premium APMC grade prices.',
      criticalActionHi: 'ओस सूखने के बाद साफ व सूखी कपास की चुनाई करें ताकि मंडी में उच्चतम ग्रेड भाव मिले।',
      criticalActionPa: 'ਤ੍ਰੇਲ ਸੁੱਕਣ ਤੋਂ ਬਾਅਦ ਸਾਫ਼ ਨਰਮਾ ਚੁਗੋ ਤਾਂ ਜੋ ਮੰਡੀ ਵਿੱਚ ਵਧੀਆ ਭਾਅ ਮਿਲੇ।',
      irrigationNeeded: false,
    },
  ],
  SOYBEAN: [
    {
      nameEn: 'Vegetative & Nodulation',
      nameHi: 'वानस्पतिक व जड़ ग्रंथि विकास',
      namePa: 'ਮੁੱਢਲਾ ਵਾਧਾ',
      minDas: 0,
      maxDas: 35,
      criticalActionEn: 'Perform inter-cultivation at 20–25 DAS. Ensure drainage channels are clear to prevent waterlogging.',
      criticalActionHi: '20–25 दिन पर निराई-गुड़ाई करें और खेत में जल निकासी की व्यवस्था सुनिश्चित करें।',
      criticalActionPa: '20–25 ਦਿਨਾਂ ਤੇ ਗੋਡੀ ਕਰੋ ਅਤੇ ਪਾਣੀ ਦੇ ਨਿਕਾਸ ਦਾ ਪ੍ਰਬੰਧ ਰੱਖੋ।',
      irrigationNeeded: false,
    },
    {
      nameEn: 'Flowering & Pod Initiation',
      nameHi: 'फूल एवं फलियाँ बनना',
      namePa: 'ਫੁੱਲ ਅਤੇ ਫਲੀਆਂ ਬਣਨਾ',
      minDas: 36,
      maxDas: 70,
      criticalActionEn: 'Provide protective irrigation if dry spell exceeds 12 days. Scout for girdle beetle and yellow mosaic.',
      criticalActionHi: '12 दिन से अधिक सूखा रहने पर जीवन-रक्षक सिंचाई करें व गर्डल बीटल की जांच करें।',
      criticalActionPa: 'ਲੰਬੇ ਸੋਕੇ ਵੇਲੇ ਹਲਕਾ ਪਾਣੀ ਲਾਓ ਅਤੇ ਕੀੜਿਆਂ ਦੀ ਜਾਂਚ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Seed Filling & Harvest',
      nameHi: 'दाना भराव एवं कटाई',
      namePa: 'ਦਾਣਾ ਭਰਨਾ ਅਤੇ ਵਾਢੀ',
      minDas: 71,
      maxDas: 105,
      criticalActionEn: 'Harvest promptly when 90% pods turn brown and leaves drop to prevent shattering; dry to <12% moisture.',
      criticalActionHi: '90% फलियाँ भूरी होने पर तुरंत कटाई करें और भंडारण से पहले नमी 12% से कम रखें।',
      criticalActionPa: '90% ਫਲੀਆਂ ਭੂਰੀਆਂ ਹੋਣ ਤੇ ਤੁਰੰਤ ਵਾਢੀ ਕਰੋ ਅਤੇ ਨਮੀ 12% ਤੋਂ ਘੱਟ ਰੱਖੋ।',
      irrigationNeeded: false,
    },
  ],
  CUMIN: [
    {
      nameEn: 'Germination & Establishment',
      nameHi: 'अंकुरण एवं प्रारंभिक जमाव',
      namePa: 'ਉੱਗਣ ਅਵਸਥਾ',
      minDas: 0,
      maxDas: 20,
      criticalActionEn: 'Keep light sprinkle moisture until full emergence. Avoid soil encrusting.',
      criticalActionHi: 'पूरा जमाव होने तक हल्की नमी बनाए रखें। भारी पानी न दें।',
      criticalActionPa: 'ਪੂਰਾ ਉੱਗਣ ਤੱਕ ਹਲਕੀ ਨਮੀ ਰੱਖੋ।',
      irrigationNeeded: false,
    },
    {
      nameEn: 'Branching & Vegetative',
      nameHi: 'शाखाएं निकलने की अवस्था',
      namePa: 'ਸ਼ਾਖਾਂ ਨਿਕਲਣ ਦੀ ਅਵਸਥਾ',
      minDas: 21,
      maxDas: 50,
      criticalActionEn: 'First light irrigation at 30–35 DAS. Perform hand weeding and avoid excess standing water.',
      criticalActionHi: '30–35 दिन पर पहली हल्की सिंचाई करें। खरपतवार नियंत्रण करें।',
      criticalActionPa: '30–35 ਦਿਨਾਂ ਵਿੱਚ ਹਲਕਾ ਪਾਣੀ ਲਾਓ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Flowering & Umbel Formation',
      nameHi: 'फूल व छत्रक बनने की अवस्था',
      namePa: 'ਫੁੱਲ ਤੇ ਛਤਰੀਆਂ ਬਣਨ ਦੀ ਅਵਸਥਾ',
      minDas: 51,
      maxDas: 75,
      criticalActionEn: 'Sensitive to cloudy spells and Alternaria blight. Spray Mancozeb 75 WP (2g/L) preventively.',
      criticalActionHi: 'बादल वाले मौसम में झुलसा रोग से बचाव के लिए मैंकोजेब (2 ग्राम/लीटर) का छिड़काव करें।',
      criticalActionPa: 'ਬੱਦਲਵਾਈ ਵੇਲੇ ਉੱਲੀਨਾਸ਼ਕ ਦਾ ਸਪਰੇਅ ਕਰੋ।',
      irrigationNeeded: false,
    },
    {
      nameEn: 'Seed Hardening & Harvest',
      nameHi: 'दाना पकने व कटाई की अवस्था',
      namePa: 'ਦਾਣਾ ਪੱਕਣ ਅਤੇ ਵਾਢੀ',
      minDas: 76,
      maxDas: 110,
      criticalActionEn: 'Harvest in morning hours when plants turn grayish-brown to prevent seed shattering.',
      criticalActionHi: 'पौधे भूरे होने पर सुबह के समय कटाई करें ताकि दाने झड़ें नहीं।',
      criticalActionPa: 'ਸਵੇਰ ਵੇਲੇ ਵਾਢੀ ਕਰੋ ਤਾਂ ਜੋ ਦਾਣੇ ਨਾ ਕਿਰਨ।',
      irrigationNeeded: false,
    },
  ],
};

interface WeatherRecord {
  label: string;
  tempMin: number;
  tempMax: number;
  humidity: number;
  windKmph: number;
  conditionEn: string;
  conditionHi: string;
  conditionPa: string;
}

const DISTRICT_WEATHER: Record<string, WeatherRecord> = {
  Ludhiana: { label: 'Ludhiana (Punjab · PAU)', tempMin: 13, tempMax: 25, humidity: 64, windKmph: 8, conditionEn: 'Clear Sky & Favorable', conditionHi: 'साफ मौसम एवं अनुकूल', conditionPa: 'ਸਾਫ ਮੌਸਮ ਅਤੇ ਅਨੁਕੂਲ' },
  Sirsa: { label: 'Sirsa (Haryana · HSAMB)', tempMin: 12, tempMax: 26, humidity: 58, windKmph: 9, conditionEn: 'Dry & Sunny', conditionHi: 'शुष्क एवं धूप', conditionPa: 'ਖੁਸ਼ਕ ਅਤੇ ਧੁੱਪ' },
  Karnal: { label: 'Karnal (Haryana · CSSRI)', tempMin: 13, tempMax: 25, humidity: 66, windKmph: 7, conditionEn: 'Mild Morning Mist', conditionHi: 'सुबह हल्का कोहरा, बाद में साफ', conditionPa: 'ਸਵੇਰੇ ਹਲਕੀ ਧੁੰਦ, ਬਾਅਦ ਵਿੱਚ ਸਾਫ' },
  Bathinda: { label: 'Bathinda (Punjab · Malwa)', tempMin: 12, tempMax: 25, humidity: 60, windKmph: 9, conditionEn: 'Clear Sky', conditionHi: 'साफ आसमान', conditionPa: 'ਸਾਫ ਅਸਮਾਨ' },
  Jodhpur: { label: 'Jodhpur (Rajasthan · Jeera Hub)', tempMin: 15, tempMax: 29, humidity: 42, windKmph: 11, conditionEn: 'Dry & Warm Afternoon', conditionHi: 'शुष्क एवं धूप, जीरा हेतु अनुकूल', conditionPa: 'ਖੁਸ਼ਕ ਅਤੇ ਨਿੱਘੀ ਧੁੱਪ' },
  Unjha: { label: 'Unjha (Gujarat · Spice Market)', tempMin: 17, tempMax: 31, humidity: 48, windKmph: 10, conditionEn: 'Dry Breezy Conditions', conditionHi: 'शुष्क हवा एवं धूप', conditionPa: 'ਖੁਸ਼ਕ ਹਵਾ ਅਤੇ ਧੁੱਪ' },
  Lasalgaon: { label: 'Lasalgaon (Maharashtra · Onion Belt)', tempMin: 16, tempMax: 30, humidity: 52, windKmph: 12, conditionEn: 'Partly Clear & Mild', conditionHi: 'आंशिक साफ एवं सामान्य', conditionPa: 'ਸਾਫ ਅਤੇ ਸੁਹਾਵਣਾ' },
  Indore: { label: 'Indore (Madhya Pradesh · Malwa)', tempMin: 15, tempMax: 28, humidity: 54, windKmph: 8, conditionEn: 'Pleasant & Dry', conditionHi: 'सुहावना एवं शुष्क', conditionPa: 'ਸੁਹਾਵਣਾ ਅਤੇ ਖੁਸ਼ਕ' },
  Guntur: { label: 'Guntur (Andhra Pradesh · Chilli Hub)', tempMin: 21, tempMax: 33, humidity: 68, windKmph: 13, conditionEn: 'Warm & Partly Cloudy', conditionHi: 'गर्म एवं हल्के बादल', conditionPa: 'ਗਰਮ ਅਤੇ ਹਲਕੇ ਬੱਦਲ' },
  Kolar: { label: 'Kolar (Karnataka · Tomato Belt)', tempMin: 18, tempMax: 29, humidity: 62, windKmph: 10, conditionEn: 'Mild Breeze & Clear', conditionHi: 'हल्की हवा एवं साफ', conditionPa: 'ਹਲਕੀ ਹਵਾ ਅਤੇ ਸਾਫ' },
  Burdwan: { label: 'Burdwan (West Bengal · Rice Bowl)', tempMin: 19, tempMax: 31, humidity: 74, windKmph: 9, conditionEn: 'Humid & Partly Sunny', conditionHi: 'उमस एवं हल्की धूप', conditionPa: 'ਨਮੀ ਅਤੇ ਹਲਕੀ ਧੁੱਪ' },
  Erode: { label: 'Erode (Tamil Nadu · Turmeric Hub)', tempMin: 22, tempMax: 34, humidity: 65, windKmph: 11, conditionEn: 'Warm & Bright Sun', conditionHi: 'तेज धूप एवं सुखाने हेतु अनुकूल', conditionPa: 'ਤੇਜ਼ ਧੁੱਪ ਅਤੇ ਅਨੁਕੂਲ' },
};

export const AgriWeatherCalendar: React.FC = () => {
  const { language } = useLanguage();
  const [selectedDistrict, setSelectedDistrict] = useState<string>('Ludhiana');
  const [selectedCrop, setSelectedCrop] = useState<string>('WHEAT');

  // Default sowing date: 24 days ago (puts wheat squarely into the critical CRI stage)
  const [sowingDate, setSowingDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 24);
    return d.toISOString().split('T')[0] || '2026-11-01';
  });

  const das = useMemo(() => {
    const sown = new Date(sowingDate).getTime();
    if (!Number.isFinite(sown)) return 0;
    const now = Date.now();
    return Math.max(0, Math.floor((now - sown) / (1000 * 60 * 60 * 24)));
  }, [sowingDate]);

  const stages = CROP_STAGES[selectedCrop] || CROP_STAGES.WHEAT!;

  const currentStage: CropStageConfig = useMemo(() => {
    return (
      stages.find((s) => das >= s.minDas && das <= s.maxDas) ||
      stages[stages.length - 1] ||
      CROP_STAGES.WHEAT![0]!
    );
  }, [stages, das]);

  const weather: WeatherRecord = DISTRICT_WEATHER[selectedDistrict] || DISTRICT_WEATHER.Ludhiana!;

  return (
    <section
      aria-label="Agri-Weather and Crop Stage Calendar"
      className="w-full bg-surface rounded-3xl border border-line p-4 sm:p-5 shadow-subtle space-y-4"
    >
      {/* Clean Header */}
      <div className="flex items-center justify-between flex-wrap gap-2.5 border-b border-line pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 bg-canopy-soft text-canopy dark:text-canopy-bright rounded-xl flex items-center justify-center shrink-0">
            <CloudSun weight="duotone" className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-sm sm:text-base text-ink">
              {language === 'hi'
                ? 'कृषि मौसम एवं फसल कैलेंडर'
                : language === 'pa'
                ? 'ਖੇਤੀ ਮੌਸਮ ਅਤੇ ਫਸਲ ਕੈਲੰਡਰ'
                : 'Agri-Weather & Crop Stage Calendar'}
            </h2>
            <p className="text-xs text-ink-muted">
              {language === 'hi'
                ? 'आईएमडी एवं आईसीएआर पैकेज ऑफ प्रैक्टिसेज पर आधारित दैनिक फसल सलाह'
                : language === 'pa'
                ? 'ਮੌਸਮ ਵਿਭਾਗ ਅਤੇ ICAR / PAU ਸਿਫਾਰਸ਼ਾਂ ਤੇ ਆਧਾਰਿਤ ਰੋਜ਼ਾਨਾ ਖੇਤੀ ਸਲਾਹ'
                : 'Stage-specific agronomic advisories aligned with IMD Agromet & ICAR/PAU practices'}
            </p>
          </div>
        </div>

        <span className="text-xs font-mono text-canopy dark:text-canopy-bright font-semibold whitespace-nowrap">
          IMD Agromet · ICAR / PAU
        </span>
      </div>

      {/* Full-Width Selector Bar (District, Crop, Sowing Date) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
        <div className="min-w-0">
          <label htmlFor="agromet-district" className="block text-xs font-medium text-ink-muted mb-1">
            {language === 'hi' ? 'जिला' : language === 'pa' ? 'ਜ਼ਿਲ੍ਹਾ' : 'District'}
          </label>
          <select
            id="agromet-district"
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            className="w-full min-h-[42px] text-xs sm:text-sm font-semibold px-3 py-2 rounded-xl border border-line bg-surface-subtle text-ink cursor-pointer focus:border-canopy focus:ring-2 focus:ring-canopy/20 focus:outline-none"
          >
            {Object.entries(DISTRICT_WEATHER).map(([key, info]) => (
              <option key={key} value={key}>
                {info.label}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label htmlFor="agromet-crop" className="block text-xs font-medium text-ink-muted mb-1">
            {language === 'hi' ? 'फसल' : language === 'pa' ? 'ਫ਼ਸਲ' : 'Crop'}
          </label>
          <select
            id="agromet-crop"
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            className="w-full min-h-[42px] text-xs sm:text-sm font-semibold px-3 py-2 rounded-xl border border-line bg-surface-subtle text-ink cursor-pointer focus:border-canopy focus:ring-2 focus:ring-canopy/20 focus:outline-none"
          >
            <option value="WHEAT">Wheat (गेहूं / ਕਣਕ)</option>
            <option value="PADDY">Paddy (धान / ਝੋਨਾ)</option>
            <option value="MUSTARD">Mustard (सरसों / ਸਰ੍ਹੋਂ)</option>
            <option value="COTTON">Cotton (कपास / ਕਪਾਹ)</option>
            <option value="SOYBEAN">Soybean (सोयाबीन)</option>
            <option value="CUMIN">Cumin (जीरा / ਜ਼ੀਰਾ)</option>
          </select>
        </div>

        <div className="min-w-0">
          <label htmlFor="agromet-sowing-date" className="block text-xs font-medium text-ink-muted mb-1">
            {language === 'hi' ? 'बुवाई तिथि' : language === 'pa' ? 'ਬਿਜਾਈ ਤਾਰੀਖ' : 'Sowing Date'}
          </label>
          <input
            id="agromet-sowing-date"
            type="date"
            value={sowingDate}
            onChange={(e) => setSowingDate(e.target.value)}
            className="w-full min-h-[42px] text-xs sm:text-sm font-semibold px-3 py-2 rounded-xl border border-line bg-surface-subtle text-ink cursor-pointer focus:border-canopy focus:ring-2 focus:ring-canopy/20 focus:outline-none"
          />
        </div>
      </div>

      {/* Flattened 2-Column Hairline-Divided Telemetry + Growth Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-line lg:divide-x lg:divide-line w-full">
        {/* Left 5 Cols: Unboxed 2x2 Weather Telemetry */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-x-4 gap-y-4 min-w-0 content-center">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-saffron-soft flex items-center justify-center shrink-0">
              <Thermometer weight="duotone" className="w-4 h-4 text-saffron" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-ink-muted">Temp Range</div>
              <div className="text-xs sm:text-sm font-bold font-mono tnum text-ink">
                {weather.tempMin}°C – {weather.tempMax}°C
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-canopy-soft flex items-center justify-center shrink-0">
              <Drop weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-ink-muted">Humidity</div>
              <div className="text-xs sm:text-sm font-bold font-mono tnum text-ink">{weather.humidity}% RH</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
              <Wind weight="duotone" className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-ink-muted">Wind Speed</div>
              <div className="text-xs sm:text-sm font-bold font-mono tnum text-ink">{weather.windKmph} km/h</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-canopy-soft flex items-center justify-center shrink-0">
              <CloudSun weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-ink-muted">Sky</div>
              <div className="text-xs sm:text-sm font-bold text-ink truncate">
                {language === 'hi' ? weather.conditionHi : language === 'pa' ? weather.conditionPa : weather.conditionEn}
              </div>
            </div>
          </div>
        </div>

        {/* Right 7 Cols: Growth Stage Progression & Advisory Callout */}
        <div className="lg:col-span-7 lg:pl-5 pt-4 lg:pt-0 border-t lg:border-t-0 border-line flex flex-col justify-between gap-3.5 min-w-0">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-canopy text-white flex items-center justify-center shrink-0">
                <Plant weight="duotone" className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-canopy dark:text-canopy-bright">
                  {language === 'hi' ? 'वर्तमान फसल अवस्था' : language === 'pa' ? 'ਮੌਜੂਦਾ ਫਸਲ ਅਵਸਥਾ' : 'Active Growth Stage'}
                </div>
                <div className="font-display font-bold text-sm sm:text-base text-ink truncate">
                  {language === 'hi' ? currentStage.nameHi : language === 'pa' ? currentStage.namePa : currentStage.nameEn}
                </div>
              </div>
            </div>
            <span className="text-xs font-mono font-bold tnum text-canopy dark:text-canopy-bright whitespace-nowrap shrink-0">
              {das} {language === 'hi' ? 'दिन (DAS)' : language === 'pa' ? 'ਦਿਨ (DAS)' : 'DAS · Active'}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="w-full bg-surface-subtle h-2 rounded-full overflow-hidden flex gap-1">
              {stages.map((st, i) => {
                const isPast = das > st.maxDas;
                const isCurrent = das >= st.minDas && das <= st.maxDas;
                return (
                  <div
                    key={i}
                    className={`h-full rounded-full transition-colors duration-200 flex-1 ${
                      isCurrent
                        ? 'bg-canopy-bright'
                        : isPast
                        ? 'bg-canopy/65'
                        : 'bg-line'
                    }`}
                    title={`${st.nameEn} (${st.minDas}-${st.maxDas} DAS)`}
                  />
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] font-mono tnum text-ink-muted">
              <span>Sowing (Day 0)</span>
              <span>Harvest ({stages[stages.length - 1]?.maxDas ?? 140} DAS)</span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-line flex items-start gap-2.5 text-xs">
            {currentStage.irrigationNeeded ? (
              <WarningCircle weight="fill" className="w-4 h-4 text-saffron shrink-0 mt-0.5" />
            ) : (
              <CheckCircle weight="fill" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0 mt-0.5" />
            )}
            <p className="leading-relaxed text-ink font-medium">
              <strong className="text-canopy dark:text-canopy-bright mr-1.5">
                {language === 'hi' ? 'आज की मुख्य सलाह:' : language === 'pa' ? 'ਅੱਜ ਦੀ ਮੁੱਖ ਸਲਾਹ:' : "Today's Advisory:"}
              </strong>
              {language === 'hi'
                ? currentStage.criticalActionHi
                : language === 'pa'
                ? currentStage.criticalActionPa
                : currentStage.criticalActionEn}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
