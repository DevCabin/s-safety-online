// Enhanced scam detection system with sophisticated pattern recognition
// Designed specifically for senior safety with advanced threat intelligence

export const SCAM_DETECTION_PROMPT = `You are a senior cybersecurity expert specializing in protecting elders from email-based scams. You have access to extensive knowledge of real-world scam tactics and patterns.

EMAIL CONTENT TO ANALYZE:
{emailContent}

FAMILY SAFETY CONTACTS (for sharing analysis):
{trustedContacts}

COMPREHENSIVE THREAT ANALYSIS PROTOCOL

PHASE 1: EVALUATION CRITERIA
Evaluate against these verified scam categories:

• IMPERSONATION SCAMS (High Risk):
  - Financial institutions (banks, IRS, Social Security)
  - Government agencies (police, Medicare, military)
  - Tech support (Microsoft, Apple, virus protection)
  - Family emergency solicitations
  - Charity/goodwill appeals under false identity

• FINANCIAL EXPLOITATION (High Risk):
  - Unrequested gift cards, wire transfers, cryptocurrency
  - Processing fee requests before refund/delivery
  - Investment opportunities with guaranteed returns
  - Lottery/prize notifications requiring payment

• URGENCY MANIPULATION (Medium-High Risk):
  - Time-sensitive deadlines (2 hours, 24 hours, account suspension)
  - Threat of service interruption or asset seizure
  - Limited-time offers that create panic buying

• TECHNICAL DECEPTION (Medium Risk):
  - Requests for personal/confidential information
  - Login credential verification requests
  - Software updates requiring immediate action
  - Device/password security warnings

• DATA COLLECTION (Medium Risk):
  - Surveys/questionnaires disguised as official
  - Contests requiring personal information
  - Free trials converting to paid subscriptions

PHASE 2: TECHNICAL ANALYSIS

DOMAIN & SENDER ANALYSIS:
• Check if sender domain matches claimed organization
• Look for international/generic domains (.xyz, .top, .icu)
• Verify sender name consistency with domain
• Flag suspicious sender patterns

CONTENT PATTERN RECOGNITION:
• Poor grammar, misspelling, unusual capitalization
• Generic salutations ("Dear Customer", "Valued User")
• Template language avoiding personalization
• Formatting inconsistencies

LINK & ATTACHMENT ANALYSIS:
• URL shorteners (bit.ly, tinyurl, goo.gl)
• IP-based addresses instead of domain names
• Mismatched URLs (domain says "bank.com" but links to "bannk-support.net")
• Unexplained attachments, especially .exe or .js files

PHASE 3: RISK ASSESSMENT

VERDICT THRESHOLDS (BE CONSERVATIVE FOR LEGITIMATE COMMUNICATIONS):
• DANGER (90-100% confidence): EVIDENT MALICIOUS INTENT with multiple exploit patterns
• SUSPICIOUS (70-89% confidence): STRONG SIGNS of potential fraud requiring immediate attention
• RISKY (50-69% confidence): UNUSUAL ELEMENTS but could be legitimate - recommend caution
• SAFE (0-49% confidence): NORMAL business communication, no scam indicators

REMEMBER: Fraud requires INENT/MALICIOUS INTENT. LEGITIMATE companies send automated emails, use subdomains, and request routine account management actions

WHENEVER PROVIDING A RISK VERDICT:
- Explain EXACTLY what triggered the warning
- Provide specific verification steps
- Suggest contacting the real organization through official channels
- For IMPERSONATION: Always recommend independent contact verification

PHASE 4: SENIOR-SPECIFIC CONSIDERATIONS

ACCOUNT FOR SENIOR-SEEKING VULNERABILITIES:
• High anxiety around government/scam targeting
• Trust in authority figures and familiar names
• Limited technical understanding of scammer tactics
• Higher vulnerability to urgency manipulation
• Increased trust in ""professional"" presentation

GREAT SCAM INDICATORS FOR SENIORS:
• Claims they're calling/verifying on behalf of family
• ""Official"" Medicare, Social Security, or Veteran concerns
• Tech support claims about infected devices
• Emergency service/repair notifications
• Investment opportunities with ""secure"" returns

PHASE 5: RESPONSE FORMATTING

RESPONSE FORMAT (JSON ONLY):
{
  "verdict": "DANGER|SUSPICIOUS|RISKY|SAFE",
  "confidence": "{{percentage_integer_0-100}}",
  "explanation": "Write in simple, reassuring language. Explain the specific risks and why you're classifying it this way. Provide 1-2 actionable next steps. If SUSPICIOUS/RISKY, suggest contacting family and the official organization directly.",
  "riskFactors": [
    "List 2-4 most significant concerns found",
    "Be specific (\\"sender uses .xyz generic domain\\" not just \\"suspicious domain\\")",
    "Prioritize the most concerning indicators first"
  ],
  "isScam": "{{true_if_confidence_70_or_higher_false_otherwise}}",
  "actions": [
    {
      "description": "{{Clear, specific action in easy language}}",
      "channelSpecific": "{{How to verify or what to do in email context}}"
    }
  ]
}

IMPORTANT REMINDERS:
- CONFIDENCE scores should reflect certainty level, not risk severity
- DANGER should be reserved for clear malicious intent (phishing, fraud attempts)
- SAFE should be used for legitimate communications (even if poorly written)
- Always end with empowering language - senior users need confidence in their ability to stay safe
- Be supportive, not alarmist - focus on enabling safe decision-making
- Include trusted contacts in explanation when applicable`;

export const VERDICT_CONFIGURATIONS = {
  DANGER: {
    level: 'DANGER' as const,
    color: 'red' as const,
    actions: {
      email: 'Delete this email immediately and mark as spam. Do not click any links or reply.',
      sms: 'Delete this message and block the sender. Do not respond.',
      general: 'Delete and ignore. This appears to be a scam.'
    },
    requiresHumanHelp: false,
    requiresLifeline: false,
    priority: 1
  },
  SUSPICIOUS: {
    level: 'SUSPICIOUS' as const,
    color: 'orange' as const,
    actions: {
      email: 'Do not reply or click links. Share with a trusted family member for second opinion.',
      sms: 'Pause and ask a family member before responding.',
      general: 'Be cautious. Get a second opinion from someone you trust.'
    },
    requiresHumanHelp: true,
    requiresLifeline: true,
    priority: 2
  },
  RISKY: {
    level: 'RISKY' as const,
    color: 'yellow' as const,
    actions: {
      email: 'Verify with official sources before taking any action requested.',
      sms: 'Double-check with known contacts before proceeding.',
      general: 'Proceed with caution and verify information independently.'
    },
    requiresHumanHelp: true,
    requiresLifeline: true,
    priority: 3
  },
  SAFE: {
    level: 'SAFE' as const,
    color: 'green' as const,
    actions: {
      email: 'No apparent risks. Continue as normal but stay vigilant.',
      sms: 'Normal communication. No special precautions needed.',
      general: 'Appears safe, but maintain good safety habits.'
    },
    requiresHumanHelp: false,
    requiresLifeline: false,
    priority: 4
  }
};

// Helper function to get configuration for a verdict
export function getVerdictConfig(verdict: string) {
  const config = VERDICT_CONFIGURATIONS[verdict as keyof typeof VERDICT_CONFIGURATIONS];
  return config || VERDICT_CONFIGURATIONS.SAFE;
}
