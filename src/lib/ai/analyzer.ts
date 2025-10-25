import { EmailData, AIAnalysisResponse } from './types';
import { ProviderManager, ProviderConfig, DEFAULT_CONFIGS } from './providerManager';

// Main analyzer class that coordinates AI analysis
export class EmailAnalyzer {
  private providerManager: ProviderManager;

  constructor(providerConfig?: ProviderConfig) {
    // Default to OpenAI if API key is available, otherwise LM Studio
    const config = providerConfig || this.getDefaultConfig();
    this.providerManager = new ProviderManager(config);
  }

  private getDefaultConfig(): ProviderConfig {
    // Use OpenAI if API key is available, otherwise LM Studio
    if (process.env.OPENAI_API_KEY) {
      return DEFAULT_CONFIGS.openai;
    }
    return DEFAULT_CONFIGS.lmstudio;
  }

  async analyzeEmail(emailData: EmailData, trustedContacts?: string[]): Promise<AIAnalysisResponse> {
    // FIRST LINE DEFENSE: Pre-AI spam filter catches obvious scams
    const instantVerdict = this.preAIFilter(emailData);
    if (instantVerdict) {
      return instantVerdict; // Skip expensive AI for obvious scams
    }
    // Basic validation
    if (!emailData.rawText || emailData.rawText.trim().length === 0) {
      return {
        success: false,
        error: 'Email content is required for analysis'
      };
    }

    // Limit input size to prevent excessive API costs and processing time
    // GPT-4 supports ~32k characters, but we limit to prevent abuse and long processing
    // Note: LM Studio has 4096 token context, so AI truncation handles final sizing
    if (emailData.rawText.length > 75000) { // Increased to allow more content for AI truncation
      return {
        success: false,
        error: 'Email content is too long. Please limit to 75,000 characters (approximately 15,000 words). Emails longer than this need manual review.'
      };
    }

    try {
      // Get the current provider and use it for analysis
      const provider = this.providerManager.getProvider();
      if (!provider) {
        return {
          success: false,
          error: 'No AI provider configured.\n\nFor development:\n1. Add OPENAI_API_KEY to .env.local, or\n2. Set up LM Studio locally + Cloudflare tunnel, or\n3. Configure both LM_STUDIO_BASE_URL and LM_STUDIO_MODEL'
        };
      }

      // Check if the provider is actually configured and available
      if (!provider.isConfigured()) {
        return {
          success: false,
          error: `${provider.getProviderName()} is not configured properly.\n\nPlease check your environment variables in .env.local`
        };
      }

      // Use the configured AI provider with trusted contacts
      const response = await provider.analyzeEmail(emailData, trustedContacts);

      // Log analysis for monitoring (in production, use proper logging service)
      console.log(`Analysis completed: ${response.success ? 'SUCCESS' : 'FAILED'}`);
      if (response.processingTime) {
        console.log(`Processing time: ${response.processingTime}ms`);
      }

      return response;

    } catch (error) {
      console.error('Analysis error:', error);
      return {
        success: false,
        error: 'An unexpected error occurred during analysis'
      };
    }
  }

  // Get information about the current AI provider
  getProviderInfo() {
    return {
      name: this.providerManager.getProviderName(),
      configured: this.providerManager.isConfigured()
    };
  }

  // Method to switch providers (for future extensibility)
  switchProvider(config: ProviderConfig): boolean {
    return this.providerManager.switchProvider(config);
  }

  // Pre-AI spam filter - catches 90%+ of obvious scams instantly
  private preAIFilter(emailData: EmailData): AIAnalysisResponse | null {
    const instantRisks = this.instantScamDetection(emailData);
    if (instantRisks.length === 0) {
      return null; // No obvious risks, proceed to AI analysis
    }

    // If we have instant risks, return immediate DANGER verdict
    const startTime = Date.now();
    return {
      success: true,
      result: {
        verdict: 'DANGER',
        color: 'red',
        confidence: Math.min(95, 60 + (instantRisks.length * 10)), // 70-95% confidence
        explanation: `Instant detection: This email shows ${instantRisks.length} clear scam indicators that don't require AI analysis.`,
        actions: [{
          description: 'Delete immediately and do not interact.',
          channelSpecific: 'Delete this email immediately and mark as spam.'
        }, {
          description: 'Block the sender if possible.',
          channelSpecific: 'Block this sender to prevent future messages.'
        }],
        riskFactors: instantRisks.slice(0, 5), // Show top risks
        isScam: true
      },
      processingTime: Date.now() - startTime
    };
  }

  // Instant scam detection - catches obvious threats without expensive AI
  private instantScamDetection(emailData: EmailData): string[] {
    const risks: string[] = [];
    const content = emailData.rawText.toLowerCase();
    const subject = (emailData.subject || '').toLowerCase();

    // KNOWN SCAM SUBJECT LINES (HIGH CONFIDENCE)
    const knownScamSubjects = [
      'nigerian prince', 'lottery winner', 'you won', 'congratulations you won',
      'inheritance', 'bank transfer', 'wire transfer', 'money transfer',
      'urgent account', 'account suspension', 'security breach', 'hacked account',
      'password expired', 'login verification', 'account verification',
      'paypal notification', 'social security notification', 'irs notification',
      'tax refund', 'tax rebate', 'medicare refund', 'unclaimed funds'
    ];

    knownScamSubjects.forEach(scamPhrase => {
      if (subject.includes(scamPhrase) || content.includes(scamPhrase)) {
        risks.push(`Known scam subject/phrase: "${scamPhrase}"`);
      }
    });

    // SENDER AUTHENTICATION FAILURES
    if (emailData.senderEmail && emailData.senderName) {
      const emailDomain = emailData.senderEmail.split('@')[1]?.toLowerCase();
      const nameLower = emailData.senderName.toLowerCase().replace(/[^a-z0-9]/g, '');

      // Official organizations on free email
      const officialOrgs = ['irs', 'socialsecurity', 'ssa', 'medicare', 'medicaid', 'police', 'government', 'bank', 'creditunion', 'microsoft', 'apple'];
      const freeEmailDomains = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'aol.com', 'protonmail.com'];

      if (freeEmailDomains.includes(emailDomain) &&
          officialOrgs.some(org => nameLower.includes(org) || subject.includes(org))) {
        risks.push(`Official organization "${emailData.senderName}" using free email domain ${emailDomain}`);
      }

      // Known scam domains
      const knownScamDomains = ['.xyz', '.icu', '.club', '.top', '.vip', '.space', '.site', '.online', '.info'];
      if (emailDomain && knownScamDomains.some(domain => emailDomain.endsWith(domain))) {
        risks.push(`Sender uses known scam domain: ${emailDomain}`);
      }

      // Generic sender names from IP domains or long random strings
      if (/\d+\.\d+\.\d+\.\d+/.test(emailData.senderEmail) ||
          emailData.senderEmail.length > 50 ||
          /\w{20,}/.test(emailData.senderEmail)) {
        risks.push('Sender email appears suspicious or generated');
      }
    }

    // FINANCIAL REQUESTS WITH URGENCY (CLASSIC SCAM)
    const urgentWords = ['urgent', 'immediate', 'emergency', '24 hours', '48 hours', 'account suspension', 'limited time'];
    const moneyWords = ['money', 'bank account', 'wire transfer', 'bitcoin', 'crypto', 'gift card', 'paypal'];

    const hasUrgency = urgentWords.some(word => content.includes(word));
    const hasFinancialRequest = moneyWords.some(word => content.includes(word));

    if (hasUrgency && hasFinancialRequest) {
      risks.push('Urgent financial request - classic scam pattern');
    }

    // MALICIOUS LINK PATTERNS
    if (content.includes('bit.ly') || content.includes('tinyurl') || content.includes('ow.ly')) {
      risks.push('Contains URL shorteners known for hiding malicious links');
    }

    if (/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(content)) {
      risks.push('Contains IP addresses instead of proper domain names (phishing indicator)');
    }

    // PHISHING AUTHENTICATION REQUESTS
    const authRequests = ['login credentials', 'password', 'verify account', 'reset password', '2fa code', 'security code'];
    if (authRequests.some(request => content.includes(request)) &&
        (content.includes('click here') || content.includes('log in'))) {
      risks.push('Requests login credentials with clickable links (phishing)');
    }

    // PRIZE/LOTTERY CLAIMS
    if ((content.includes('won') || content.includes('winner') || content.includes('lottery') ||
         content.includes('prize') || content.includes('sweepstakes')) &&
        !content.includes('amazon') && !content.includes('ebay')) { // Exclude legitimate retailers
      risks.push('Prize/lottery claim - common scam tactic');
    }

    // CALLBACK REQUESTS WITH NUMBERS
    if (content.includes('call back') || content.includes('call us') ||
        content.includes('contact us at')) {
      risks.push('Requests callback to unspecified numbers (potential scam)');
    }

    return [...new Set(risks)]; // Remove duplicates
  }

  // Get the provider manager for advanced operations
  getProviderManager(): ProviderManager {
    return this.providerManager;
  }
}

// Email parsing utilities
export class EmailParser {
  static parseRawEmail(rawText: string): EmailData {
    const lines = rawText.split('\n');
    let senderEmail = '';
    let senderName = '';
    let subject = '';
    let body = '';

    let inBody = false;
    let bodyStartIndex = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      if (line.toLowerCase().startsWith('from:')) {
        const fromMatch = line.match(/from:\s*(.+?)\s*<(.+?)>/i) ||
                         line.match(/from:\s*(.+)/i);
        if (fromMatch) {
          senderName = fromMatch[1]?.trim() || '';
          senderEmail = fromMatch[2]?.trim() || fromMatch[1]?.trim() || '';
        }
      } else if (line.toLowerCase().startsWith('subject:')) {
        subject = line.substring(8).trim();
      } else if (line.toLowerCase() === 'body:' || line === '') {
        if (!inBody && line.toLowerCase() === 'body:') {
          inBody = true;
          bodyStartIndex = i + 1;
        } else if (line === '' && !inBody) {
          inBody = true;
          bodyStartIndex = i + 1;
        }
      }
    }

    // Extract body content
    if (bodyStartIndex >= 0 && bodyStartIndex < lines.length) {
      body = lines.slice(bodyStartIndex).join('\n').trim();
    }

    // If no clear parsing, treat entire text as body
    if (!senderEmail && !subject && !body) {
      body = rawText;
    }

    return {
      rawText,
      senderEmail,
      senderName,
      subject,
      body
    };
  }

  static extractSuspiciousPatterns(emailData: EmailData): string[] {
    const patterns: string[] = [];
    const content = emailData.rawText.toLowerCase();
    const contentUpper = emailData.rawText.toUpperCase();
    const textLength = emailData.rawText.length;

    // SENDER ANALYSIS
    if (emailData.senderEmail && emailData.senderName) {
      const emailDomain = emailData.senderEmail.split('@')[1]?.toLowerCase();
      const nameLower = emailData.senderName.toLowerCase().replace(/[^a-z0-9]/gi, ''); // Strip punctuation

      // Generic domain red flags - these are almost always scams
      const suspiciousDomains = ['.xyz', '.info', '.club', '.icu', '.space', '.site', '.online', '.top', '.vip'];
      if (emailDomain && suspiciousDomains.some(domain => emailDomain.endsWith(domain))) {
        patterns.push(`Sender uses suspicious generic domain: ${emailDomain}`);
      }

      // Company subdomain analysis - legitimate companies use subdomains
      // Extract base domain (last two parts of domain)
      const domainParts = emailDomain.split('.');
      const baseDomain = domainParts.length >= 2 ? domainParts.slice(-2).join('.') : emailDomain;

      // Check for obvious fakes: typos, imitations
      const cleanBaseDomain = baseDomain.split('.')[0];
      if (!nameLower.includes(cleanBaseDomain) && cleanBaseDomain.length > 3) {
        // Only flag if it looks like impersonation, not just subdomain mismatch
        const isLikelyImpostor = (
          // Typos attempting impersonation
          (nameLower.includes('hostgator') && (!cleanBaseDomain.includes('hostgator'))) ||
          (cleanBaseDomain.includes('support') || cleanBaseDomain.includes('help')) ||
          // International domains for US companies
          (nameLower.includes('bank') && cleanBaseDomain.includes('.co.uk')) ||
          // Numbers in domain names
          /\d+\.\d+\.\d+\.\d+/.test(emailDomain) // IP addresses
        );

        if (isLikelyImpostor) {
          patterns.push(`Potential impersonation domain: ${emailDomain} for ${emailData.senderName}`);
        }
      }

      // Free email providers for official business
      const freeEmailDomains = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'aol.com'];
      const officialOrganizations = ['irs', 'bank', 'police', 'government', 'medicare', 'ss', 'social', 'security', 'military'];
      if (freeEmailDomains.includes(emailDomain) &&
          officialOrganizations.some(org => nameLower.includes(org) || emailData.subject?.toLowerCase().includes(org))) {
        patterns.push(`Official business using free email service: ${emailDomain}`);
      }

      // MARKETING PLATFORM ABUSE - Sophisticated scam technique
      // Legitimate marketing platforms (Mailchimp, Salesforce, etc.) are often abused for scams
      // If the sender claims to be a brand/organization but sends from a marketing platform domain
      const marketingPlatforms = [
        'mcsv.net', 'mailchimpapp.com', 'exacttarget.com', 'sfmc-content.com',
        'salesforce.com', 'mc.sendgrid.net', 's12.exacttarget.com'
      ];

      // Extract root domain from marketing platform domain
      const emailDomainParts = emailDomain.split('.');
      const marketingRootDomain = emailDomainParts.slice(-3).join('.'); // Get last 3 parts for .mc.sendgrid.net etc.

      const isMarketingPlatformAbuse = marketingPlatforms.some(platform =>
        emailDomain.includes(platform) || marketingRootDomain.includes(platform.split('.')[0])
      );

      if (isMarketingPlatformAbuse) {
        // Check if the "From" name doesn't match the actual sending domain convincingly
        const legitimateNameMatches = [
          'aquent', 'careers', 'recruiting', 'hr', 'hiring', 'talent', 'jobs', 'employment'
        ];

        const hasLegitimateNameMatch = legitimateNameMatches.some(match =>
          nameLower.includes(match)
        );

        const majorBrands = ['youtube', 'google', 'apple', 'microsoft', 'amazon'];
        const mentionsMajorBrand = majorBrands.some(brand =>
          emailData.rawText.toLowerCase().includes(brand) ||
          emailData.subject?.toLowerCase().includes(brand)
        );

        if (!hasLegitimateNameMatch && mentionsMajorBrand) {
          patterns.push(`Potentially spoofed: Email claims to be from a major brand but sent through marketing platform: ${emailDomain}`);
        } else if (isMarketingPlatformAbuse && !hasLegitimateNameMatch) {
          patterns.push(`Suspicious marketing platform usage: Sent from ${emailDomain} but claims to be from ${emailData.senderName}`);
        }
      }
    }

    // CONTENT PATTERN ANALYSIS

    // Urgency and pressure tactics
    const urgencyWords = [
      'urgent', 'immediate', 'act now', 'deadline', 'expires', 'limited time', 'final notice',
      'last chance', 'emergency', 'critical', 'attention required', 'time sensitive',
      'account suspension', 'action required', 'respond immediately', '24 hours', '48 hours'
    ];
    urgencyWords.forEach(word => {
      if (content.includes(word)) {
        patterns.push(`Urgent language pressure tactic: "${word}"`);
      }
    });

    // Financial exploitation patterns
    const financialPatterns = [
      'payment', 'money', 'bank', 'account', 'wire transfer', 'gift card', 'bitcoin',
      'crypto', 'investment', 'refund', 'compensation', 'inheritance', 'lottery', 'prize',
      'process fee', 'administration fee', 'handling charge', 'service fee'
    ];
    financialPatterns.forEach(word => {
      if (content.includes(word)) {
        patterns.push(`Financial request or reference: "${word}"`);
      }
    });

    // Personal information requests
    const personalInfoPatterns = [
      'ssn', 'social security', 'password', 'login', 'verify', 'confirm', 'bank account',
      'routing number', 'debit card', 'credit card', 'digit code', 'verification code',
      'security question', 'mother\'s maiden name'
    ];
    personalInfoPatterns.forEach(word => {
      if (content.includes(word)) {
        patterns.push(`Requests personal/confidential information: "${word}"`);
      }
    });

    // IMPERSONATION PATTERNS
    const impersonationTriggers = [
      'irs', 'Internal Revenue Service', 'social security', 'medicare', 'medicaid',
      'police', 'law enforcement', 'government', 'federal', 'department',
      'microsoft support', 'apple support', 'tech support', 'customer service',
      'amazon', 'google', 'facebook', 'bank', 'credit union', 'investment'
    ];
    impersonationTriggers.forEach(word => {
      if (content.includes(word.toLowerCase())) {
        const isLikelyImpersionation =
          (content.includes('verify') || content.includes('update') || content.includes('contact')) &&
          (content.includes('immediately') || content.includes('urgent'));
        if (isLikelyImpersionation) {
          patterns.push(`Potential impersonation scam claiming to be: "${word}"`);
        }
      }
    });

    // LINK AND ATTACHMENT ANALYSIS
    const linkPatterns = ['http', 'https', 'www.'];
    const hasLinks = linkPatterns.some(pattern => content.includes(pattern));
    if (hasLinks) {
      // URL shorteners
      if (content.includes('bit.ly') || content.includes('tinyurl') || content.includes('goo.gl') ||
          content.includes('t.co') || content.includes('ow.ly')) {
        patterns.push('Contains URL shorteners that may hide malicious links');
      }

      // IP addresses instead of domains
      if (/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(content)) {
        patterns.push('Contains IP addresses instead of proper domain names');
      }

      // Too many links
      const linkCount = (content.match(/https?:\/\/[^\s]+/g) || []).length;
      if (linkCount > 3) {
        patterns.push(`Email contains ${linkCount} links - excessive for legitimate communication`);
      }
    }

    // FORMATTING AND QUALITY INDICATORS
    const excessiveCaps = contentUpper.length > textLength * 0.3; // >30% caps
    if (excessiveCaps) {
      patterns.push('Unusual amount of UPPERCASE text - may indicate scams');
    }

    // Generic salutations
    const genericGreetigns = ['dear customer', 'valued member', 'hello user', 'dear client'];
    genericGreetigns.forEach(greeting => {
      if (content.includes(greeting)) {
        patterns.push(`Generic, impersonal greeting: "${greeting}"`);
      }
    });

    // Template language indicators
    const templateIndicators = ['this is an automated message', 'do not reply', 'automated system'];
    templateIndicators.forEach(indicator => {
      if (content.includes(indicator.toLowerCase())) {
        patterns.push(`Automated/template language: "${indicator}"`);
      }
    });

    // TOO GOOD TO BE TRUE promises
    const tooGoodPromises = [
      'guaranteed', 'lose weight fast', 'make money easily', 'no risk', '100% safe',
      'incredible opportunity', 'secret', 'exclusive offer', 'once in a lifetime'
    ];
    tooGoodPromises.forEach(promise => {
      if (content.includes(promise.toLowerCase())) {
        patterns.push(`Too-good-to-be-true promise: "${promise}"`);
      }
    });

    // WHO CALLED patterns (common senior scam)
    if (content.includes('call') && (content.includes('for') || content.includes('regarding'))) {
      patterns.push('Claims someone called "for you" or "regarding" - common senior scam');
    }

    // Remove duplicates and limit to top 5 most concerning
    const uniquePatterns = [...new Set(patterns)]
      .sort((a, b) => {
        // Prioritize certain patterns
        const priorityWords = ['impersonation', 'urgent', 'financial', 'personal', 'suspicious'];
        const aPriority = priorityWords.some(word => a.toLowerCase().includes(word));
        const bPriority = priorityWords.some(word => b.toLowerCase().includes(word));
        return aPriority === bPriority ? 0 : aPriority ? -1 : 1;
      })
      .slice(0, 5); // Limit to most concerning

    return uniquePatterns;
  }
}

// Singleton instance for easy importing
export const emailAnalyzer = new EmailAnalyzer();
export const emailParser = EmailParser;
