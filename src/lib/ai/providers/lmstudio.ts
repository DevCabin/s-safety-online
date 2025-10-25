import {
  AIProvider,
  EmailData,
  AIAnalysisResponse,
  AnalysisResult,
  VerdictAction
} from '../types';
import { SCAM_DETECTION_PROMPT, getVerdictConfig } from '../prompts';

export interface LMStudioConfig {
  baseUrl: string; // e.g., "https://your-tunnel.cloudflare.com" or "http://localhost:1234"
  model: string;  // e.g., "meta-llama-3-8b-instruct"
  temperature?: number;
  maxTokens?: number;
}

export class LMStudioProvider implements AIProvider {
  private config: LMStudioConfig;
  private isConfiguredFlag: boolean;

  constructor(config: LMStudioConfig) {
    this.config = {
      temperature: 0.3,
      maxTokens: 1000,
      ...config
    };

    // Check if we can reach the LM Studio server
    this.isConfiguredFlag = this.validateConfiguration();
  }

  getProviderName(): string {
    return `LM Studio (${this.config.model})`;
  }

  isConfigured(): boolean {
    return this.isConfiguredFlag;
  }

  private validateConfiguration(): boolean {
    // Basic validation - in production you might want to test the connection
    return !!(this.config.baseUrl && this.config.model);
  }

  async analyzeEmail(emailData: EmailData, trustedContacts?: string[]): Promise<AIAnalysisResponse> {
    const startTime = Date.now();

    if (!this.isConfigured()) {
      return {
        success: false,
        error: 'LM Studio provider not properly configured'
      };
    }

    try {
      // Check model context limits (approximate: ~3.5 chars per token)
      // Use more conservative estimate for HTML emails and longer content
      const estimatedTokens = emailData.rawText.length / 3.0; // More conservative estimate
      const modelContextLimit = 3600; // Even more conservative buffer

      if (estimatedTokens > modelContextLimit) {
        // Intelligently truncate: keep headers, truncate body
        const truncatedData = this.truncateEmailForContext(emailData, modelContextLimit);
        emailData = truncatedData;

        // Note: User will see truncated analysis warning
        console.log(`Email truncated for context: ${estimatedTokens} → ${(truncatedData.rawText.length / 3.5).toFixed(0)} tokens`);
      }

      // Format the email content for analysis
      const emailContent = this.formatEmailContent(emailData);

      // Format trusted contacts for the prompt
      const contactsText = trustedContacts && trustedContacts.length > 0
        ? trustedContacts.map(contact => `- ${contact}`).join('\n')
        : 'No trusted contacts available';

      // Create the prompt with the email content and trusted contacts
      let prompt = SCAM_DETECTION_PROMPT.replace('{emailContent}', emailContent);
      prompt = prompt.replace('{trustedContacts}', contactsText);

      // Make request to LM Studio server using chat completions endpoint
      const response = await fetch(`${this.config.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            {
              role: 'user',
              content: `You are a cybersecurity expert focused on protecting seniors from scams. Always respond with valid JSON only.\n\n${prompt}`
            }
          ],
          temperature: 0.3,
          max_tokens: 1000,
          stream: false,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          success: false,
          error: `LM Studio API error: ${response.status} ${response.statusText}. Details: ${errorText}`,
          processingTime: Date.now() - startTime
        };
      }

      const data = await response.json();
      console.log('LM Studio raw response:', JSON.stringify(data, null, 2));

      const content = data.choices?.[0]?.message?.content;

      if (!content) {
        return {
          success: false,
          error: `No response content from LM Studio API. Response: ${JSON.stringify(data)}`
        };
      }

      console.log('Raw LM Studio response content:', content);

      let analysis;

      try {
        // Try parsing as JSON first
        analysis = JSON.parse(content) as {
          verdict: string;
          confidence: number;
          explanation: string;
          riskFactors: string[];
          isScam: boolean;
          actions: Array<{ description: string; channelSpecific?: string }>;
        };
      } catch (parseError) {
        console.log('JSON parsing failed, attempting natural language parsing');
        // Fallback to natural language parsing for Llama responses
        const parsed = this.parseNaturalLanguageResponse(content);

        if (!parsed) {
          return {
            success: false,
            error: 'Could not parse AI response in either JSON or natural language format',
            processingTime: Date.now() - startTime
          };
        }

        analysis = parsed;
      }

      // Convert to our internal format
      const result = this.convertToAnalysisResult(analysis);

      // Add truncation notice if email was truncated
      const wasTruncated = estimatedTokens > modelContextLimit;
      if (wasTruncated && result.explanation) {
        result.explanation += '\n\n[Note: This analysis was based on a truncated version of the email due to length limitations.]';
      }

      return {
        success: true,
        result,
        processingTime: Date.now() - startTime
      };
    } catch (error) {
      console.error('LM Studio analysis error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        processingTime: Date.now() - startTime
      };
    }
  }

  private formatEmailContent(emailData: EmailData): string {
    let content = '';

    if (emailData.senderEmail || emailData.senderName) {
      content += `FROM: ${emailData.senderName || ''} <${emailData.senderEmail || ''}>\n`;
    }

    if (emailData.subject) {
      content += `SUBJECT: ${emailData.subject}\n`;
    }

    content += '\nBODY:\n';
    content += emailData.body || emailData.rawText;

    return content;
  }

  private convertToAnalysisResult(analysis: {
    verdict: string;
    confidence: number;
    explanation: string;
    riskFactors: string[];
    isScam: boolean;
    actions: Array<{ description: string; channelSpecific?: string }>;
  }): AnalysisResult {
    const verdict = analysis.verdict || 'SAFE';
    const config = getVerdictConfig(verdict);

    // Create appropriate actions based on verdict
    const actions: VerdictAction[] = [{
      description: config.actions.general,
      channelSpecific: config.actions.email
    }];

    return {
      verdict: config.level,
      color: config.color,
      confidence: analysis.confidence || 75,
      explanation: analysis.explanation || 'Analysis completed',
      actions,
      riskFactors: analysis.riskFactors || [],
      isScam: analysis.isScam || false
    };
  }

  // Intelligently truncate email content to fit model context limits
  private truncateEmailForContext(emailData: EmailData, maxTokens: number): EmailData {
    // Be much more aggressive with truncation for LM Studio context limits
    const maxChars = Math.floor(maxTokens * 2.5); // Very conservative: ~2.5 chars per token

    // Strip HTML tags first to reduce token count significantly
    const stripHtmlTags = (text: string) => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const strippedContent = stripHtmlTags(emailData.rawText);

    let content = strippedContent;

    // If still too long, truncate aggressively
    if (content.length > maxChars) {
      // Keep only the first 60% of the truncated, cleaned content
      const maxContentLength = Math.floor(maxChars * 0.6);
      content = content.substring(0, maxContentLength) + '\n\n[CONTENT TRUNCATED FOR ANALYSIS DUE TO LENGTH]';
    }

    return {
      ...emailData,
      body: content,
      rawText: `FROM: ${emailData.senderName || ''} <${emailData.senderEmail || ''}>\nSUBJECT: ${emailData.subject || ''}\n\nCLEANED_CONTENT:\n${content}`
    };
  }

  // Parse natural language responses from Llama models when JSON fails
  private parseNaturalLanguageResponse(content: string): {
    verdict: string;
    confidence: number;
    explanation: string;
    riskFactors: string[];
    isScam: boolean;
    actions: Array<{ description: string; channelSpecific?: string }>;
  } | null {
    const lowerContent = content.toLowerCase();

    // Extract verdict from keywords
    let verdict = 'SAFE';
    let confidence = 50;

    if (lowerContent.includes('danger') || lowerContent.includes('high risk') || lowerContent.includes('scam')) {
      verdict = 'DANGER';
      confidence = 95;
    } else if (lowerContent.includes('suspicious') || lowerContent.includes('caution')) {
      verdict = 'SUSPICIOUS';
      confidence = 75;
    } else if (lowerContent.includes('risky') || lowerContent.includes('unsafe')) {
      verdict = 'RISKY';
      confidence = 65;
    }

    // Extract risk factors from common patterns
    const riskFactors: string[] = [];
    if (content.includes('from unknown sender')) riskFactors.push('Unknown sender');
    if (content.includes('urgent') || content.includes('immediate action')) riskFactors.push('Urgent language');
    if (content.includes('financial request') || content.includes('money')) riskFactors.push('Financial requests');
    if (content.includes('link') || content.includes('attached file')) riskFactors.push('Suspicious attachments/links');

    // If no risk factors were extracted, add a generic one
    if (riskFactors.length === 0 && verdict !== 'SAFE') {
      riskFactors.push('Multiple suspicious indicators detected');
    }

    // Generate actions based on verdict
    const actions = this.generateActionsFromVerdict(verdict);

    return {
      verdict,
      confidence,
      explanation: content.length > 200 ? content.substring(0, 200) + '...' : content,
      riskFactors,
      isScam: verdict === 'DANGER',
      actions
    };
  }

  // Generate appropriate actions based on verdict level
  private generateActionsFromVerdict(verdict: string): Array<{ description: string; channelSpecific?: string }> {
    switch (verdict) {
      case 'DANGER':
        return [{
          description: 'Delete immediately and report to your email provider.',
          channelSpecific: 'Delete the email and mark as spam.'
        }];
      case 'SUSPICIOUS':
        return [{
          description: 'Do not respond or click links. Verify through official channels.',
          channelSpecific: 'Pause and get verification before any action.'
        }];
      case 'RISKY':
        return [{
          description: 'Seek second opinion from trusted contact.',
          channelSpecific: 'Share with family member or call bank directly.'
        }];
      default:
        return [{
          description: 'No immediate action required. Stay vigilant.',
          channelSpecific: 'Keep as normal but remain cautious.'
        }];
    }
  }

  // Update configuration (useful for dynamic provider switching)
  updateConfig(newConfig: Partial<LMStudioConfig>) {
    this.config = { ...this.config, ...newConfig };
    this.isConfiguredFlag = this.validateConfiguration();
  }
}
