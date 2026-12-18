import crypto from 'node:crypto';
import type { JourneyConfig } from '../../server/types/serviceTypes.ts';

export const DEV_JOURNEY_CODE = 'DEV_FARMER_PROCUREMENT_REGISTRATION';
export const DEV_JOURNEY_VERSION = '1.0.0-dev';
export const DEV_PACK_VERSION = '2026.12-dev.1';

export const DEV_DEMO_DISCLAIMER_EN =
  'DEVELOPMENT DEMONSTRATION JOURNEY ONLY: This workflow uses a sample agricultural procurement information pack for engineering and testing. It is NOT an official government scheme guide or eligibility decision.';
export const DEV_DEMO_DISCLAIMER_HI =
  'केवल डेवलपमेंट डेमो यात्रा: यह प्रवाह परीक्षण के लिए एक नमूना सूचना पैक पर आधारित है। यह कोई आधिकारिक सरकारी पोर्टल या पात्रता निर्णय नहीं है।';

export const DEV_FARMER_PROCUREMENT_CONFIG: JourneyConfig = {
  journeyCode: DEV_JOURNEY_CODE,
  version: DEV_JOURNEY_VERSION,
  ruleVersion: '1.0.0-dev',
  packScope: 'DEVELOPMENT_DEMO',
  disclaimerEn: DEV_DEMO_DISCLAIMER_EN,
  disclaimerHi: DEV_DEMO_DISCLAIMER_HI,
  pathways: [
    {
      pathwayCode: 'OWNER_CULTIVATOR_MSP',
      titleEn: 'Land-Owning Farmer Crop Procurement Token Readiness (Demo)',
      titleHi: 'भूमि-स्वामी किसान फसल खरीद टोकन तैयारी (डेमो)',
      titlePa: 'ਜ਼ਮੀਨ-ਮਾਲਕ ਕਿਸਾਨ ਫ਼ਸਲ ਖਰੀਦ ਟੋਕਨ ਤਿਆਰੀ (ਡੈਮੋ)',
      descriptionEn:
        'Preparation guide for land-owning cultivators intending to register seasonal produce at an authorized procurement center.',
      descriptionHi:
        'अपनी भूमि पर खेती करने वाले किसानों द्वारा अधिकृत खरीद केंद्र पर पंजीकरण की तैयारी का डेमो मार्गदर्शन।',
      matchKeywords: ['own land', 'owner', 'khud ki zameen', 'jamabandi', 'msp', 'bechna', 'gehu', 'dhan'],
      conditionExpr: {
        allOf: [{ field: 'cultivatorType', op: 'eq', value: 'OWNER' }],
      },
    },
    {
      pathwayCode: 'TENANT_SHARECROPPER_MSP',
      titleEn: 'Tenant / Lease Cultivator Procurement Readiness (Demo)',
      titleHi: 'किराए/बटाईदार किसान फसल खरीद तैयारी (डेमो)',
      titlePa: 'ਠੇਕੇ/ਬਟਾਈਦਾਰ ਕਿਸਾਨ ਫ਼ਸਲ ਖਰੀਦ ਤਿਆਰੀ (ਡੈਮੋ)',
      descriptionEn:
        'Preparation checklist including consent/lease documentation for cultivators working on leased agricultural land.',
      descriptionHi:
        'ठेके या बटाई की भूमि पर खेती करने वाले किसानों के लिए सहमति/पट्टा दस्तावेज़ सहित तैयारी सूची।',
      matchKeywords: ['lease', 'tenant', 'theka', 'batai', 'kiraye', 'sharecropper'],
      conditionExpr: {
        allOf: [{ field: 'cultivatorType', op: 'eq', value: 'TENANT_LEASE' }],
      },
    },
  ],
  intakeSlots: [
    {
      slotKey: 'state',
      labelEn: 'State',
      labelHi: 'राज्य',
      labelPa: 'ਰਾਜ',
      promptEn: 'Which state is your agricultural land located in?',
      promptHi: 'आपकी खेती की जमीन किस राज्य में स्थित है?',
      promptPa: 'ਤੁਹਾਡੀ ਖੇਤੀ ਵਾਲੀ ਜ਼ਮੀਨ ਕਿਸ ਰਾਜ ਵਿੱਚ ਹੈ?',
      valueType: 'string',
      required: true,
      sensitiveCategory: 'NONE',
    },
    {
      slotKey: 'district',
      labelEn: 'District',
      labelHi: 'जिला',
      labelPa: 'ਜ਼ਿਲ੍ਹਾ',
      promptEn: 'Which district and nearest mandi area do you belong to?',
      promptHi: 'आपका जिला और नजदीकी मंडी क्षेत्र कौन-सा है?',
      promptPa: 'ਤੁਹਾਡਾ ਜ਼ਿਲ੍ਹਾ ਅਤੇ ਨਜ਼ਦੀਕੀ ਮੰਡੀ ਕਿਹੜੀ ਹੈ?',
      valueType: 'string',
      required: true,
      sensitiveCategory: 'NONE',
    },
    {
      slotKey: 'cropType',
      labelEn: 'Crop to Sell',
      labelHi: 'बेची जाने वाली फसल',
      labelPa: 'ਵੇਚੀ ਜਾਣ ਵਾਲੀ ਫ਼ਸਲ',
      promptEn: 'Which crop do you want to register for seasonal procurement (e.g., Wheat, Paddy, Mustard)?',
      promptHi: 'आप किस फसल के लिए खरीद पंजीकरण की तैयारी करना चाहते हैं (जैसे गेहूँ, धान, सरसों)?',
      promptPa: 'ਤੁਸੀਂ ਕਿਸ ਫ਼ਸਲ ਦੀ ਖਰੀਦ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਦੀ ਤਿਆਰੀ ਕਰਨੀ ਚਾਹੁੰਦੇ ਹੋ (ਜਿਵੇਂ ਕਣਕ, ਝੋਨਾ, ਸਰ੍ਹੋਂ)?',
      valueType: 'string',
      required: true,
      sensitiveCategory: 'NONE',
    },
    {
      slotKey: 'cultivatorType',
      labelEn: 'Cultivation Ownership Type',
      labelHi: 'खेती का प्रकार (स्वयं की भूमि / पट्टा)',
      labelPa: 'ਕਾਸ਼ਤ ਦੀ ਕਿਸਮ (ਖ਼ੁਦ ਦੀ ਜ਼ਮੀਨ / ਠੇਕਾ)',
      promptEn: 'Are you cultivating on your own family/titled land (OWNER) or leased/sharecropped land (TENANT_LEASE)?',
      promptHi: 'क्या आप अपनी भूमि पर खेती करते हैं या ठेके/बटाई की जमीन पर?',
      promptPa: 'ਕੀ ਤੁਸੀਂ ਆਪਣੀ ਜ਼ਮੀਨ ਤੇ ਖੇਤੀ ਕਰਦੇ ਹੋ ਜਾਂ ਠੇਕੇ/ਬਟਾਈ ਤੇ?',
      valueType: 'enum',
      enumValues: ['OWNER', 'TENANT_LEASE'],
      required: true,
      sensitiveCategory: 'NONE',
    },
    {
      slotKey: 'hasAadhaarLinkedMobileReady',
      labelEn: 'Aadhaar-linked Mobile Available (Yes/No — Do NOT enter Aadhaar number)',
      labelHi: 'आधार-लिंक्ड मोबाइल उपलब्ध (हाँ/नहीं — कृपया आधार नंबर न लिखें)',
      labelPa: 'ਆਧਾਰ-ਲਿੰਕਡ ਮੋਬਾਈਲ ਉਪਲਬਧ (ਹਾਂ/ਨਹੀਂ — ਆਧਾਰ ਨੰਬਰ ਨਾ ਦਿਓ)',
      promptEn: 'Do you have an Aadhaar-linked active mobile number for OTP? (Answer Yes or No only; do not share your Aadhaar number.)',
      promptHi: 'क्या आपके पास OTP के लिए आधार से जुड़ा मोबाइल नंबर उपलब्ध है? (केवल हाँ या नहीं बताएं; आधार नंबर न बताएं।)',
      promptPa: 'ਕੀ ਤੁਹਾਡੇ ਕੋਲ OTP ਲਈ ਆਧਾਰ ਨਾਲ ਜੁੜਿਆ ਮੋਬਾਈਲ ਹੈ? (ਸਿਰਫ਼ ਹਾਂ ਜਾਂ ਨਹੀਂ ਦੱਸੋ, ਆਧਾਰ ਨੰਬਰ ਨਾ ਦੱਸੋ।)',
      valueType: 'boolean',
      required: true,
      sensitiveCategory: 'AADHAAR_STATUS_ONLY',
    },
    {
      slotKey: 'hasLandRecordCopyReady',
      labelEn: 'Land Record / Jamabandi / Khatauni Copy Ready',
      labelHi: 'भूमि अभिलेख (जमाबंदी/खतौनी) प्रति उपलब्ध',
      labelPa: 'ਜ਼ਮੀਨ ਦਾ ਰਿਕਾਰਡ (ਜਮਾਂਬੰਦੀ) ਉਪਲਬਧ',
      promptEn: 'Do you have your latest Jamabandi / Khatauni / land record copy available?',
      promptHi: 'क्या आपके पास नवीनतम जमाबंदी / खतौनी / भूमि रिकॉर्ड की प्रति उपलब्ध है?',
      promptPa: 'ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਤਾਜ਼ਾ ਜਮਾਂਬੰਦੀ / ਜ਼ਮੀਨ ਦੇ ਰਿਕਾਰਡ ਦੀ ਕਾਪੀ ਹੈ?',
      valueType: 'boolean',
      required: true,
      conditionExpr: {
        allOf: [{ field: 'cultivatorType', op: 'eq', value: 'OWNER' }],
      },
      sensitiveCategory: 'NONE',
    },
    {
      slotKey: 'hasOwnerConsentLeaseDocReady',
      labelEn: 'Landowner Lease / Batai Consent Letter Ready',
      labelHi: 'भूमि मालिक का पट्टा/सहमति पत्र उपलब्ध',
      labelPa: 'ਜ਼ਮੀਨ ਮਾਲਕ ਦਾ ਠੇਕਾ/ਸਹਿਮਤੀ ਪੱਤਰ ਉਪਲਬਧ',
      promptEn: 'As a tenant cultivator, do you have a signed lease agreement or landowner consent declaration plus owner land extract?',
      promptHi: 'किराए/बटाई किसान के रूप में क्या आपके पास हस्ताक्षरित पट्टा या भूमि मालिक का सहमति पत्र उपलब्ध है?',
      promptPa: 'ਠੇਕੇ ਤੇ ਖੇਤੀ ਲਈ ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਲਿਖਤੀ ਠੇਕਾ ਜਾਂ ਜ਼ਮੀਨ ਮਾਲਕ ਦਾ ਸਹਿਮਤੀ ਪੱਤਰ ਹੈ?',
      valueType: 'boolean',
      required: true,
      conditionExpr: {
        allOf: [{ field: 'cultivatorType', op: 'eq', value: 'TENANT_LEASE' }],
      },
      sensitiveCategory: 'NONE',
    },
    {
      slotKey: 'hasAadhaarSeededBankAccountReady',
      labelEn: 'Bank Passbook / DBT-Seeded Account Status Ready (Do NOT share account no.)',
      labelHi: 'बैंक पासबुक / DBT-सीडेड खाता तैयार (खाता संख्या साझा न करें)',
      labelPa: 'ਬੈਂਕ ਪਾਸਬੁੱਕ / DBT ਖਾਤਾ ਤਿਆਰ (ਖਾਤਾ ਨੰਬਰ ਨਾ ਦਿਓ)',
      promptEn: 'Do you have a bank passbook front page with Aadhaar DBT seeding confirmed? (Answer Yes or No only.)',
      promptHi: 'क्या आपके पास आधार DBT से जुड़े बैंक खाते की पासबुक उपलब्ध है? (केवल हाँ या नहीं बताएं।)',
      promptPa: 'ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਆਧਾਰ DBT ਨਾਲ ਜੁੜੇ ਬੈਂਕ ਖਾਤੇ ਦੀ ਪਾਸਬੁੱਕ ਹੈ? (ਸਿਰਫ਼ ਹਾਂ ਜਾਂ ਨਹੀਂ ਦੱਸੋ।)',
      valueType: 'boolean',
      required: true,
      sensitiveCategory: 'BANK_STATUS_ONLY',
    },
  ],
  requirementRules: [
    {
      ruleCode: 'RULE_DEMO_CROP_SEASONAL_INFO',
      descriptionEn: 'Citizen state, district, and target crop must be specified for procurement center mapping.',
      descriptionHi: 'खरीद केंद्र मिलान के लिए राज्य, जिला और फसल का विवरण आवश्यक है।',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 1.1 — Registration Scope',
      conditionExpr: {
        allOf: [
          { field: 'state', op: 'exists' },
          { field: 'district', op: 'exists' },
          { field: 'cropType', op: 'exists' },
        ],
      },
      severity: 'MANDATORY',
      failureGuidanceEn: 'Provide your state, district, and intended crop so relevant regional guidance applies.',
      failureGuidanceHi: 'कृपया अपना राज्य, जिला और फसल बताएं।',
    },
    {
      ruleCode: 'RULE_DEMO_OTP_IDENTITY_LINK',
      descriptionEn: 'An active Aadhaar-linked mobile number is indicated for portal OTP verification (never share your Aadhaar digits here).',
      descriptionHi: 'पोर्टल OTP सत्यापन के लिए आधार से जुड़ा सक्रिय मोबाइल नंबर आवश्यक बताया गया है (कृपया यहाँ आधार संख्या न दें)।',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 2.1 — Citizen Identity & OTP Step',
      conditionExpr: {
        allOf: [{ field: 'hasAadhaarLinkedMobileReady', op: 'eq', value: true }],
      },
      severity: 'MANDATORY',
      failureGuidanceEn: 'Update your Aadhaar-linked mobile number at an authorized enrollment/update point before final portal submission.',
      failureGuidanceHi: 'अंतिम पोर्टल आवेदन से पहले अपने नजदीकी अधिकृत केंद्र से आधार में मोबाइल नंबर लिंक कराएं।',
    },
    {
      ruleCode: 'RULE_DEMO_LAND_OWNER_EVIDENCE',
      pathwayCode: 'OWNER_CULTIVATOR_MSP',
      descriptionEn: 'Owner-cultivators should carry a recent Jamabandi / Khatauni extract matching sown crop acreage.',
      descriptionHi: 'स्वयं की भूमि पर खेती करने वाले किसान के पास नवीनतम जमाबंदी/खतौनी प्रति होनी चाहिए।',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 2.2 — Land Record Evidence (Owner)',
      conditionExpr: {
        allOf: [{ field: 'hasLandRecordCopyReady', op: 'eq', value: true }],
      },
      severity: 'MANDATORY',
      failureGuidanceEn: 'Obtain a verified Jamabandi/Khatauni print from your state revenue portal or patwari before visiting.',
      failureGuidanceHi: 'कृपया राज्य राजस्व पोर्टल या पटवारी से नवीनतम जमाबंदी/खतौनी प्रति प्राप्त करें।',
    },
    {
      ruleCode: 'RULE_DEMO_TENANT_CONSENT_EVIDENCE',
      pathwayCode: 'TENANT_SHARECROPPER_MSP',
      descriptionEn: 'Tenant/sharecropper applicants require landowner consent/lease proof plus the parcel extract.',
      descriptionHi: 'बटाई/ठेका किसानों को भूमि मालिक का सहमति/पट्टा पत्र और खतौनी प्रति साथ रखनी होगी।',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 2.3 — Tenant / Sharecropper Declaration',
      conditionExpr: {
        allOf: [{ field: 'hasOwnerConsentLeaseDocReady', op: 'eq', value: true }],
      },
      severity: 'MANDATORY',
      failureGuidanceEn: 'Prepare a signed lease/batai consent declaration with landowner verification before applying.',
      failureGuidanceHi: 'आवेदन से पहले भूमि मालिक से हस्ताक्षरित पट्टा/सहमति पत्र तैयार कराएं।',
    },
    {
      ruleCode: 'RULE_DEMO_DBT_BANK_LINK',
      descriptionEn: 'Bank account should be DBT/NPCI seeded to receive procurement settlements.',
      descriptionHi: 'खरीद भुगतान प्राप्ति हेतु बैंक खाता DBT/NPCI से जुड़ा होना चाहिए।',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 3.1 — Direct Benefit Settlement Account',
      conditionExpr: {
        allOf: [{ field: 'hasAadhaarSeededBankAccountReady', op: 'eq', value: true }],
      },
      severity: 'MANDATORY',
      failureGuidanceEn: 'Confirm NPCI/Aadhaar seeding status on your bank passbook or bank branch before registration.',
      failureGuidanceHi: 'पंजीकरण से पहले अपनी बैंक शाखा में आधार DBT सीडिंग की पुष्टि करें।',
    },
  ],
  documentRequirements: [
    {
      docCode: 'DOC_AADHAAR_MOBILE_OTP',
      titleEn: 'Aadhaar-Linked Mobile Readiness (Status Only)',
      titleHi: 'आधार-लिंक्ड मोबाइल उपलब्धता',
      titlePa: 'ਆਧਾਰ-ਲਿੰਕਡ ਮੋਬਾਈਲ ਉਪਲਬਧਤਾ',
      requirementType: 'MANDATORY',
      satisfiedBySlotKey: 'hasAadhaarLinkedMobileReady',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 2.1 — Citizen Identity & OTP Step',
      guidanceEn: 'Keep the active mobile phone with you during portal OTP entry; do not share raw Aadhaar digits in chat.',
      guidanceHi: 'पोर्टल OTP के समय यह मोबाइल साथ रखें; चैट में आधार नंबर साझा न करें।',
    },
    {
      docCode: 'DOC_OWNER_LAND_EXTRACT',
      titleEn: 'Latest Jamabandi / Khatauni Land Extract',
      titleHi: 'नवीनतम जमाबंदी / खतौनी भूमि अभिलेख',
      titlePa: 'ਤਾਜ਼ਾ ਜਮਾਂਬੰਦੀ / ਜ਼ਮੀਨ ਰਿਕਾਰਡ',
      requirementType: 'CONDITIONAL',
      conditionExpr: {
        allOf: [{ field: 'cultivatorType', op: 'eq', value: 'OWNER' }],
      },
      satisfiedBySlotKey: 'hasLandRecordCopyReady',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 2.2 — Land Record Evidence (Owner)',
      guidanceEn: 'Bring clear copy showing khasra/survey number and crop season entry.',
      guidanceHi: 'खसरा नंबर और बोई गई फसल के विवरण सहित स्पष्ट प्रति साथ रखें।',
    },
    {
      docCode: 'DOC_TENANT_LEASE_CONSENT',
      titleEn: 'Landowner Lease / Batai Consent Declaration & Land Extract',
      titleHi: 'भूमि मालिक का पट्टा/सहमति पत्र व खतौनी प्रति',
      titlePa: 'ਜ਼ਮੀਨ ਮਾਲਕ ਦਾ ਠੇਕਾ/ਸਹਿਮਤੀ ਪੱਤਰ',
      requirementType: 'CONDITIONAL',
      conditionExpr: {
        allOf: [{ field: 'cultivatorType', op: 'eq', value: 'TENANT_LEASE' }],
      },
      satisfiedBySlotKey: 'hasOwnerConsentLeaseDocReady',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 2.3 — Tenant / Sharecropper Declaration',
      guidanceEn: 'Requires signed consent from registered landowner along with underlying parcel record.',
      guidanceHi: 'पंजीकृत भूमि मालिक का हस्ताक्षरित सहमति पत्र व भूमि अभिलेख आवश्यक।',
    },
    {
      docCode: 'DOC_DBT_BANK_PASSBOOK',
      titleEn: 'Bank Passbook Copy (Aadhaar/DBT Seeded Status)',
      titleHi: 'बैंक पासबुक प्रति (DBT सीडिंग पुष्टि)',
      titlePa: 'ਬੈਂਕ ਪਾਸਬੁੱਕ ਕਾਪੀ (DBT ਪੁਸ਼ਟੀ)',
      requirementType: 'MANDATORY',
      satisfiedBySlotKey: 'hasAadhaarSeededBankAccountReady',
      sourceId: 'DEV-DOC-PROC-01',
      pageOrSection: 'Section 3.1 — Direct Benefit Settlement Account',
      guidanceEn: 'Front page copy showing IFSC and branch details for physical/authorized submission only.',
      guidanceHi: 'केवल अधिकृत केंद्र पर आवेदन के समय पासबुक के प्रथम पृष्ठ की प्रति ले जाएं।',
    },
  ],
  referralSummaryConfig: {
    disclaimerEn:
      'MandiSaathi is a citizen guidance & readiness facilitator, NOT an official government portal or sanctioning authority. Citizen-reported checklist items are NOT verified documents. Submit applications only via authorized government channels.',
    disclaimerHi:
      'मंडीसाथी एक नागरिक सहायता व तैयारी उपकरण है, कोई सरकारी पोर्टल या स्वीकृति प्राधिकरण नहीं। नागरिक द्वारा बताए गए दस्तावेज़ सत्यापित नहीं माने जाएंगे। आवेदन केवल अधिकृत सरकारी केंद्र से करें।',
    verifiedCenterGuidanceEn:
      'No official CSC address or phone directory is bundled in this development pack. Carry this Citizen-Ready Referral Summary to your nearest authorized local procurement helpdesk or Common Service Center (CSC).',
    verifiedCenterGuidanceHi:
      'इस डेमो पैक में कोई अनधिकृत CSC पता या फोन नंबर नहीं दिया गया है। कृपया यह तैयार सारांश लेकर अपने नजदीकी अधिकृत मंडी सहायता केंद्र या जन सेवा केंद्र (CSC) जाएं।',
    citizenNextStepsEn: [
      'Review every item marked MISSING or REQUIRES_CLARIFICATION on your checklist before visiting.',
      'Carry original documents plus self-attested copies to your local authorized registration center.',
      'Verify final seasonal dates and procurement limits directly on your state official portal or mandi notice board.',
    ],
    citizenNextStepsHi: [
      'जाने से पहले अपनी चेकलिस्ट में छूटे हुए या अस्पष्ट दस्तावेज़ों को पूरा करें।',
      'मूल दस्तावेज़ और उनकी प्रतियां अपने नजदीकी अधिकृत पंजीकरण केंद्र पर ले जाएं।',
      'खरीद की अंतिम तिथि और सीमा की पुष्टि अपने राज्य के आधिकारिक पोर्टल या मंडी सूचना पट्ट से अवश्य करें।',
    ],
  },
};

export interface DevKnowledgeDocSeed {
  sourceId: string;
  documentTitle: string;
  version: string;
  publicationDate: string;
  sections: Array<{ pageOrSection: string; heading: string; relevantText: string; language: string }>;
}

export const DEV_KNOWLEDGE_DOCS: DevKnowledgeDocSeed[] = [
  {
    sourceId: 'DEV-DOC-PROC-01',
    documentTitle: '[DEVELOPMENT DEMO] Farmer Seasonal Crop Procurement Readiness Guide',
    version: '1.0.0-dev',
    publicationDate: '2026-12-01',
    sections: [
      {
        pageOrSection: 'Section 1.1 — Registration Scope',
        heading: 'Purpose and Geographic / Crop Identification',
        relevantText:
          'This development-only demonstration pack explains general readiness steps for farmers preparing to register seasonal crops (such as Wheat, Paddy, or Mustard) for procurement tokens. Citizens identify their state, district, and target crop before preparing documents. This guide is not an official government circular.',
        language: 'en',
      },
      {
        pageOrSection: 'Section 2.1 — Citizen Identity & OTP Step',
        heading: 'Aadhaar-Linked Mobile Readiness',
        relevantText:
          'Authorized portals typically send an OTP to an active Aadhaar-linked mobile number during applicant verification. Citizens should verify mobile linkage status beforehand and never share raw 12-digit Aadhaar numbers inside conversational assistant tools.',
        language: 'en',
      },
      {
        pageOrSection: 'Section 2.2 — Land Record Evidence (Owner)',
        heading: 'Owner Cultivator Land Records',
        relevantText:
          'Farmers cultivating their own titled land should keep an up-to-date Jamabandi, Khatauni, or state land extract showing survey/khasra numbers and seasonal crop entry when visiting an authorized center.',
        language: 'en',
      },
      {
        pageOrSection: 'Section 2.3 — Tenant / Sharecropper Declaration',
        heading: 'Tenant and Sharecropper Documentation',
        relevantText:
          'Tenant or sharecropper cultivators (theka/batai) generally require a signed lease agreement or landowner consent declaration together with the landowner parcel extract before local verification.',
        language: 'en',
      },
      {
        pageOrSection: 'Section 3.1 — Direct Benefit Settlement Account',
        heading: 'DBT-Seeded Bank Account',
        relevantText:
          'Procurement settlements require an active bank account linked for Direct Benefit Transfer (NPCI/DBT seeding). Carry a readable passbook front page only to authorized offline or official portal channels.',
        language: 'en',
      },
      {
        pageOrSection: 'Section 4.1 — अनुभाग 4 (हिंदी सारांश)',
        heading: 'तैयारी और गैर-प्राधिकरण अस्वीकरण',
        relevantText:
          'यह डेवलपमेंट डेमो मार्गदर्शिका केवल तैयारी चेकलिस्ट बनाने के लिए है। किसान अपनी जमीन की जमाबंदी/खतौनी, किरायेदार होने पर मालिक का सहमति पत्र, आधार-लिंक्ड मोबाइल और DBT बैंक पासबुक की तैयारी जांच सकते हैं। अंतिम पात्रता निर्णय केवल संबंधित सरकारी अधिकारी द्वारा लिया जाता है।',
        language: 'hi',
      },
    ],
  },
];

export function computeDevPackManifestSha(): string {
  const payload = JSON.stringify({ config: DEV_FARMER_PROCUREMENT_CONFIG, docs: DEV_KNOWLEDGE_DOCS });
  return crypto.createHash('sha256').update(payload).digest('hex');
}
