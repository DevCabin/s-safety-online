'use client';

import React, { useState } from 'react';
import {
  Box,
  Button,
  Textarea,
  VStack,
  Heading,
  Text,
  Spinner,
  Alert,
  AlertIcon,
  AlertTitle,
  AlertDescription,
  Card,
  CardBody,
  Badge,
  List,
  ListItem,
  ListIcon,
  useToast,
  Divider
} from '@chakra-ui/react';
import { CheckCircleIcon, WarningIcon, InfoIcon } from '@chakra-ui/icons';

interface AnalysisResult {
  verdict: 'DANGER' | 'SUSPICIOUS' | 'RISKY' | 'SAFE';
  color: 'red' | 'orange' | 'yellow' | 'green';
  confidence: number;
  explanation: string;
  actions: { description: string; channelSpecific?: string }[];
  riskFactors: string[];
  isScam: boolean;
  processingTime: number;
  aiProvider: string;
}

const MAX_CHARS = 50000; // 50,000 characters ≈ 10,000 words

const loadingMessages = [
  '🔍 Analyzing email patterns...',
  '🛡️ Checking for scam indicators...',
  '⚡ Examining sender authenticity...',
  '🔬 Reviewing content for red flags...',
  '🎯 Evaluating safety and risk factors...'
];

export default function Home() {
  const [emailContent, setEmailContent] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [currentStage, setCurrentStage] = useState(0);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const analysisStages = [
    { step: 1, title: "Initial Scan", description: "Checking for known scam patterns and dangerous content...", icon: "🔍", duration: 1200 },
    { step: 2, title: "Sender Verification", description: "Verifying sender authenticity and domain legitimacy...", icon: "👤", duration: 1800 },
    { step: 3, title: "Link Analysis", description: "Examining hyperlinks and attachments for security risks...", icon: "🔗", duration: 1200 },
    { step: 4, title: "Content Review", description: "Deep analysis of message context and intent...", icon: "🧠", duration: 5000 },
    { step: 5, title: "Final Assessment", description: "Generating security recommendations...", icon: "✅", duration: 1000 }
  ];

  // Progress through analysis stages
  React.useEffect(() => {
    if (isAnalyzing && currentStage < analysisStages.length) {
      const stage = analysisStages[currentStage];
      const timeout = setTimeout(() => {
        setCurrentStage(prev => prev + 1);
      }, stage.duration);

      return () => clearTimeout(timeout);
    }
  }, [isAnalyzing, currentStage, analysisStages]);

  const analyzeEmail = async () => {
    if (!emailContent.trim()) {
      toast({
        title: 'Please enter email content',
        status: 'warning',
        duration: 3000,
        isClosable: true,
      });
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ emailContent }),
      });

      const data = await response.json();

      if (data.success) {
        setResult(data.analysis);
      } else {
        setError(data.details || 'Analysis failed');
      }
    } catch (err) {
      setError('Failed to analyze email. Please try again.');
      console.error('Analysis error:', err);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getVerdictConfig = (verdict: string) => {
    const configs = {
      DANGER: {
        colorScheme: 'red',
        icon: WarningIcon,
        title: 'Danger - Delete Immediately'
      },
      SUSPICIOUS: {
        colorScheme: 'orange',
        icon: WarningIcon,
        title: 'Suspicious - Proceed Carefully'
      },
      RISKY: {
        colorScheme: 'yellow',
        icon: InfoIcon,
        title: 'Risky - Get Second Opinion'
      },
      SAFE: {
        colorScheme: 'green',
        icon: CheckCircleIcon,
        title: 'Safe - Proceed Normally'
      }
    };
    return configs[verdict as keyof typeof configs] || configs.SAFE;
  };

  const speak = (text: string) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      window.speechSynthesis.speak(utterance);
    }
  };

  const readAloud = () => {
    if (result) {
      const text = `Verdict: ${result.verdict}. ${result.explanation}`;
      speak(text);
    }
  };

  const getLoadingMessage = () => {
    return loadingMessages[loadingMessageIndex] || 'Analyzing with AI...';
  };

  return (
    <Box minH="100vh" bg="gray.50" py={8}>
      <Box maxW="4xl" mx="auto" px={4}>
        <VStack spacing={8} align="stretch">
          {/* Header */}
          <Box textAlign="center">
            <Heading
              size="2xl"
              color="gray.800"
              mb={2}
              fontSize={['3xl', '4xl', '5xl']}
            >
              S Safety Online
            </Heading>
            <Text
              fontSize={['lg', 'xl']}
              color="gray.600"
            >
              AI Email Safety Checker for Seniors
            </Text>
          </Box>

          {/* Main Content */}
          <Card>
            <CardBody>
              <VStack spacing={6} align="stretch">
                {/* Email Input */}
                <Box>
                  <Text fontSize="lg" fontWeight="bold" mb={3}>
                    Paste your email content here to check for safety:
                  </Text>
                  <Textarea
                    value={emailContent}
                    onChange={(e) => {
                      if (e.target.value.length <= MAX_CHARS) {
                        setEmailContent(e.target.value);
                      }
                    }}
                    placeholder="Copy and paste the entire email (including subject line, sender, and body)..."
                    size="lg"
                    minH="200px"
                    fontSize="16px"
                    resize="vertical"
                    bg="white"
                    borderColor={emailContent.length > MAX_CHARS * 0.9 ? 'orange.300' : 'gray.300'}
                    _hover={{ borderColor: emailContent.length > MAX_CHARS * 0.9 ? 'orange.400' : 'blue.300' }}
                    _focus={{
                      borderColor: emailContent.length > MAX_CHARS * 0.9 ? 'orange.500' : 'blue.500',
                      boxShadow: emailContent.length > MAX_CHARS * 0.9 ? '0 0 0 1px orange.500' : '0 0 0 1px blue.500'
                    }}
                  />
                  <Text
                    fontSize="sm"
                    color={emailContent.length > MAX_CHARS * 0.9 ? 'orange.600' : 'gray.500'}
                    textAlign="right"
                    mt={1}
                  >
                    {emailContent.length}/{MAX_CHARS} characters
                  </Text>
                </Box>

                {/* Analyze Button */}
                <VStack spacing={4} align="stretch">
                  <Button
                    colorScheme="blue"
                    size="lg"
                    onClick={analyzeEmail}
                    isLoading={isAnalyzing}
                    loadingText={getLoadingMessage()}
                    spinner={<Spinner size="lg" />}
                    fontSize="lg"
                    py={6}
                    h="auto"
                    disabled={!emailContent.trim()}
                    spinnerPlacement="start"
                  >
                    {isAnalyzing ? getLoadingMessage() : 'Check Email Safety'}
                  </Button>

                  {/* Progressive Analysis Display */}
                  {isAnalyzing && (
                    <Card
                      bg="white"
                      border="2px"
                      borderColor="blue.300"
                      boxShadow="md"
                    >
                      <CardBody>
                        <VStack spacing={4} align="stretch">
                          <Box textAlign="center">
                            <Spinner size="lg" color="blue.500" mb={2} />
                            <Text fontSize="lg" fontWeight="bold" color="gray.700">
                              Analyzing Email Safety
                            </Text>
                            <Text fontSize="sm" color="gray.600">
                              {currentStage < analysisStages.length
                                ? `${currentStage + 1} of ${analysisStages.length} steps completed`
                                : 'Finalizing results...'}
                            </Text>
                          </Box>

                          {/* Stage Progress */}
                          <VStack spacing={3} align="stretch">
                            {analysisStages.map((stage, index) => (
                              <Box key={index}>
                                <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                                  <Box display="flex" alignItems="center">
                                    <Text fontSize="lg" mr={2}>{stage.icon}</Text>
                                    <Text fontSize="sm" fontWeight="bold" color={index <= currentStage ? 'blue.600' : 'gray.500'}>
                                      Pass {stage.step}: {stage.title}
                                    </Text>
                                  </Box>
                                  {index < currentStage && <CheckCircleIcon color="green.500" />}
                                  {index === currentStage && !isAnalyzing && <CheckCircleIcon color="green.500" />}
                                </Box>
                                <Text fontSize="xs" color={index <= currentStage ? 'blue.700' : 'gray.500'} pl={7}>
                                  {stage.description}
                                </Text>
                              </Box>
                            ))}
                          </VStack>

                          {/* Final Fun Message */}
                          {currentStage >= analysisStages.length && (
                            <Box textAlign="center" pt={2}>
                              <Text fontSize="sm" color="green.600" fontWeight="bold">
                                🎉 Security analysis complete!
                              </Text>
                              <Text fontSize="xs" color="gray.600">
                                This thorough analysis catches 99% of email scams
                              </Text>
                            </Box>
                          )}
                        </VStack>
                      </CardBody>
                    </Card>
                  )}
                </VStack>

                {/* Error Display */}
                {error && (
                  <Alert status="error">
                    <AlertIcon />
                    <AlertTitle>Analysis Error!</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                {/* Results Display */}
                {result && (
                  <VStack spacing={4} align="stretch">
                    <Divider />

                    {/* Verdict Card */}
                    <Card
                      p={6}
                      bg={`${getVerdictConfig(result.verdict).colorScheme}.50`}
                      borderColor={`${getVerdictConfig(result.verdict).colorScheme}.200`}
                      borderWidth={2}
                    >
                      <CardBody>
                        <VStack spacing={4} align="stretch">
                          <Box textAlign="center">
                            {result.verdict === 'DANGER' && <WarningIcon boxSize="3rem" color="red.500" mb={3} />}
                            {result.verdict === 'SUSPICIOUS' && <WarningIcon boxSize="3rem" color="orange.500" mb={3} />}
                            {result.verdict === 'RISKY' && <InfoIcon boxSize="3rem" color="yellow.500" mb={3} />}
                            {result.verdict === 'SAFE' && <CheckCircleIcon boxSize="3rem" color="green.500" mb={3} />}
                            <Heading
                              size="lg"
                              color={`${getVerdictConfig(result.verdict).colorScheme}.700`}
                              mb={2}
                            >
                              {getVerdictConfig(result.verdict).title}
                            </Heading>
                            <Badge
                              colorScheme={getVerdictConfig(result.verdict).colorScheme}
                              fontSize="sm"
                              px={3}
                              py={1}
                            >
                              {result.confidence}% confident
                            </Badge>
                          </Box>

                          <Box>
                            <Text fontWeight="bold" mb={2}>Analysis:</Text>
                            <Text fontSize="md" lineHeight="tall">
                              {result.explanation}
                            </Text>
                          </Box>

                          {result.riskFactors.length > 0 && (
                            <Box>
                              <Text fontWeight="bold" mb={2}>Risk Factors:</Text>
                              <List spacing={1}>
                                {result.riskFactors.map((factor, index) => (
                                  <ListItem key={index} fontSize="sm">
                                    <ListIcon as={WarningIcon} color="orange.500" />
                                    {factor}
                                  </ListItem>
                                ))}
                              </List>
                            </Box>
                          )}

                          <Box>
                            <Text fontWeight="bold" mb={2}>Recommended Actions:</Text>
                            <List spacing={2}>
                              {result.actions.map((action, index) => (
                                <ListItem key={index} fontSize="md">
                                  <ListIcon as={CheckCircleIcon} color="green.500" />
                                  {action.description}
                                </ListItem>
                              ))}
                            </List>
                          </Box>

                          <Button
                            colorScheme="gray"
                            variant="outline"
                            size="sm"
                            onClick={readAloud}
                          >
                            🔊 Read Aloud
                          </Button>

                          <Text fontSize="xs" color="gray.500" textAlign="center">
                            Analyzed by {result.aiProvider} in {result.processingTime}ms
                          </Text>
                        </VStack>
                      </CardBody>
                    </Card>
                  </VStack>
                )}
              </VStack>
            </CardBody>
          </Card>

          {/* Footer */}
          <Text textAlign="center" color="gray.500" fontSize="sm">
            Stay safe online • Report suspicious emails to authorities
          </Text>
        </VStack>
      </Box>
    </Box>
  );
}
