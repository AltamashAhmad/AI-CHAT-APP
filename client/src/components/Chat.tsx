import { useState, useRef, useEffect } from 'react';
import {
  Box,
  VStack,
  Text,
  useToast,
  Spinner,
  Flex,
  IconButton,
  useColorMode,
  Textarea,
  useMediaQuery,
  Button,
  keyframes,
  useDisclosure,
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerOverlay,
  DrawerContent,
  DrawerCloseButton,
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverBody,
  PopoverArrow,
  Tooltip,
} from '@chakra-ui/react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { 
  collection, 
  addDoc,
  updateDoc,
  doc,
  query, 
  orderBy, 
  onSnapshot, 
  Timestamp,
  FirestoreError,
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { db } from '../config/firebase';
import { FiSend, FiMoon, FiSun, FiMenu, FiPlus, FiLogOut, FiEdit2, FiCheck, FiX, FiCopy, FiCheck as FiCheckCopy } from 'react-icons/fi';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
`;

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: Date;
}

export const Chat = () => {
  const [message, setMessage] = useState('');
  const [editingMessage, setEditingMessage] = useState<{ id: string; text: string } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { colorMode, toggleColorMode } = useColorMode();
  const isDark = colorMode === 'dark';
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [isMobile] = useMediaQuery("(max-width: 768px)");
  const [newChat, setNewChat] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) {
      navigate('/login');
      return;
    }

    try {
      const q = query(
        collection(db, `chats/${currentUser.uid}/messages`),
        orderBy('timestamp', 'asc')
      );

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const newMessages = snapshot.docs.map((doc) => {
            const data = doc.data();
            return {
              id: doc.id,
              text: data.text,
              sender: data.sender,
              timestamp: data.timestamp?.toDate() || new Date(),
            } as Message;
          });
          setMessages(newMessages);
          setInitializing(false);
        },
        (error) => {
          const fbError = error as FirestoreError;
          console.error('Firestore subscription error:', fbError);
          toast({
            title: 'Error',
            description: fbError.code === 'permission-denied' 
              ? 'You do not have permission to access these messages.'
              : 'Failed to load messages. Please try refreshing the page.',
            status: 'error',
            duration: 5000,
            isClosable: true,
          });
          setInitializing(false);
        }
      );

      return () => unsubscribe();
    } catch (error) {
      console.error('Firestore setup error:', error);
      setInitializing(false);
    }
  }, [currentUser, navigate, toast]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || loading || !currentUser) return;

    const userMessage = message.trim();
    setMessage('');
    setLoading(true);

    try {
      // Get the current user's ID token
      const idToken = await getAuth().currentUser?.getIdToken();
      if (!idToken) {
        throw new Error('Not authenticated');
      }

      // Add user message to Firestore
      const messageData = {
        text: userMessage,
        sender: 'user' as const,
        timestamp: Timestamp.now(),
      };

      await addDoc(collection(db, `chats/${currentUser.uid}/messages`), messageData);

      // Call Ollama API with auth token
      const response = await fetch('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({ message: userMessage }),
      });

      if (!response.ok) {
        throw new Error('Failed to get AI response');
      }

      const data = await response.json();

      // Add AI response to Firestore
      const aiMessageData = {
        text: data.response,
        sender: 'ai' as const,
        timestamp: Timestamp.now(),
      };

      await addDoc(collection(db, `chats/${currentUser.uid}/messages`), aiMessageData);
    } catch (error) {
      const description = error instanceof FirestoreError
        ? error.code === 'permission-denied'
          ? 'You do not have permission to send messages.'
          : 'Failed to send message due to a Firebase error.'
        : error instanceof Error
          ? error.message
          : 'Failed to send message';

      toast({
        title: 'Error',
        description,
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to logout',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const startNewChat = () => {
    setMessages([]);
    setNewChat(true);
    if (isMobile) {
      onClose();
    }
  };

  const handleEdit = async (messageId: string, newText: string) => {
    if (!currentUser || !newText.trim()) return;
    
    try {
      const messageRef = doc(db, `chats/${currentUser.uid}/messages/${messageId}`);
      await updateDoc(messageRef, {
        text: newText.trim(),
        timestamp: Timestamp.now(), // Update timestamp to show it was edited
      });

      // If this was a user message, we need to regenerate the AI response
      const editedMessage = messages.find(m => m.id === messageId);
      if (editedMessage?.sender === 'user') {
        // Get the current user's ID token
        const idToken = await getAuth().currentUser?.getIdToken();
        if (!idToken) {
          throw new Error('Not authenticated');
        }

        setLoading(true);
        // Call Ollama API with auth token
        const response = await fetch('http://localhost:3000/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken}`,
          },
          body: JSON.stringify({ message: newText.trim() }),
        });

        if (!response.ok) {
          throw new Error('Failed to get AI response');
        }

        const data = await response.json();

        // Find the next AI message after this one
        const messageIndex = messages.findIndex(m => m.id === messageId);
        const nextAiMessage = messages[messageIndex + 1];

        if (nextAiMessage && nextAiMessage.sender === 'ai') {
          // Update the AI response
          const aiMessageRef = doc(db, `chats/${currentUser.uid}/messages/${nextAiMessage.id}`);
          await updateDoc(aiMessageRef, {
            text: data.response,
            timestamp: Timestamp.now(),
          });
        }
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update message',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setEditingMessage(null);
      setLoading(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000); // Reset after 2 seconds
    });
  };

  if (!currentUser) {
    return null;
  }

  if (initializing) {
    return (
      <Flex 
        h="100vh" 
        w="100vw" 
        align="center" 
        justify="center" 
        bg={isDark ? 'gray.800' : 'gray.50'}
        transition="background-color 0.2s"
      >
        <VStack spacing={4}>
          <Spinner 
            size="xl" 
            color="blue.500" 
            thickness="4px" 
            speed="0.8s"
          />
          <Text fontSize="lg" color={isDark ? 'gray.300' : 'gray.600'}>
            Loading chat...
          </Text>
        </VStack>
      </Flex>
    );
  }

  return (
    <Flex h="100vh" w="100vw" overflow="hidden" bg={isDark ? 'gray.900' : 'gray.50'}>
      {/* Sidebar */}
      {!isMobile && (
        <Box
          w="280px"
          h="full"
          bg={isDark ? 'gray.800' : 'white'}
          borderRight="1px"
          borderColor={isDark ? 'gray.700' : 'gray.200'}
          display="flex"
          flexDirection="column"
          py={4}
        >
          <Box px={4} mb={6}>
            <Button
              leftIcon={<FiPlus />}
              onClick={startNewChat}
              w="full"
              colorScheme="blue"
              size="md"
              fontWeight="medium"
              borderRadius="lg"
              _hover={{
                transform: 'translateY(-1px)',
                shadow: 'md'
              }}
              transition="all 0.2s"
            >
              New Chat
            </Button>
          </Box>

          {/* Bottom Controls */}
          <Box mt="auto" px={4}>
            <VStack spacing={2} align="stretch">
              <Button
                variant="ghost"
                justifyContent="start"
                leftIcon={isDark ? <FiSun /> : <FiMoon />}
                onClick={toggleColorMode}
                color={isDark ? 'gray.300' : 'gray.600'}
                _hover={{
                  bg: isDark ? 'gray.700' : 'gray.100'
                }}
              >
                {isDark ? 'Light mode' : 'Dark mode'}
              </Button>
              <Button
                variant="ghost"
                justifyContent="start"
                leftIcon={<FiLogOut />}
                onClick={handleLogout}
                color={isDark ? 'gray.300' : 'gray.600'}
                _hover={{
                  bg: isDark ? 'gray.700' : 'gray.100'
                }}
              >
                Log out
              </Button>
            </VStack>
          </Box>
        </Box>
      )}

      {/* Mobile Drawer */}
      <Drawer isOpen={isOpen} placement="left" onClose={onClose}>
        <DrawerOverlay />
        <DrawerContent bg={isDark ? 'gray.800' : 'white'}>
          <DrawerCloseButton color={isDark ? 'gray.400' : 'gray.600'} />
          <DrawerHeader borderBottomWidth="1px" borderColor={isDark ? 'gray.700' : 'gray.200'}>
            Menu
          </DrawerHeader>
          <DrawerBody p={4}>
            <VStack spacing={4} align="stretch">
              <Button
                leftIcon={<FiPlus />}
                onClick={() => {
                  startNewChat();
                  onClose();
                }}
                colorScheme="blue"
                size="md"
                fontWeight="medium"
              >
                New Chat
              </Button>
              <Button
                variant="ghost"
                justifyContent="start"
                leftIcon={isDark ? <FiSun /> : <FiMoon />}
                onClick={toggleColorMode}
              >
                {isDark ? 'Light mode' : 'Dark mode'}
              </Button>
              <Button
                variant="ghost"
                justifyContent="start"
                leftIcon={<FiLogOut />}
                onClick={handleLogout}
              >
                Log out
              </Button>
            </VStack>
          </DrawerBody>
        </DrawerContent>
      </Drawer>

      {/* Main Chat Area */}
      <Flex
        direction="column"
        flex={1}
        h="full"
        bg={isDark ? 'gray.900' : 'gray.50'}
        position="relative"
      >
        {/* Mobile Header */}
        {isMobile && (
          <Flex
            py={4}
            px={4}
            bg={isDark ? 'gray.800' : 'white'}
            borderBottom="1px"
            borderColor={isDark ? 'gray.700' : 'gray.200'}
            align="center"
            justify="space-between"
          >
            <IconButton
              aria-label="Menu"
              icon={<FiMenu />}
              onClick={onOpen}
              variant="ghost"
              color={isDark ? 'gray.400' : 'gray.600'}
            />
            <Text fontWeight="semibold" color={isDark ? 'white' : 'gray.700'}>
              AI Assistant
            </Text>
            <Box w="8" /> {/* Spacer for alignment */}
          </Flex>
        )}

        {/* Messages Area */}
        <Box
          flex={1}
          overflowY="auto"
          px={4}
          py={6}
          css={{
            '&::-webkit-scrollbar': {
              width: '8px',
            },
            '&::-webkit-scrollbar-track': {
              background: 'transparent',
            },
            '&::-webkit-scrollbar-thumb': {
              background: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
              borderRadius: '8px',
            },
            '& ul, & ol': {
              paddingLeft: '1.5rem',
            },
            '& li': {
              marginBottom: '0.25rem',
            },
            '& p': {
              marginBottom: '0.75rem',
            },
            '& p:last-child': {
              marginBottom: 0,
            },
            '& pre': {
              background: isDark ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.05)',
              padding: '0.75rem',
              borderRadius: '0.375rem',
              overflowX: 'auto',
            },
            '& code': {
              background: isDark ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.05)',
              padding: '0.2rem 0.4rem',
              borderRadius: '0.25rem',
              fontSize: '0.875em',
            },
            '& pre code': {
              background: 'transparent',
              padding: 0,
            },
          }}
        >
          {newChat && messages.length === 0 ? (
            <Flex
              direction="column"
              align="center"
              justify="center"
              h="full"
              color={isDark ? 'gray.400' : 'gray.600'}
              textAlign="center"
              px={4}
            >
              <Text
                fontSize="2xl"
                fontWeight="bold"
                mb={4}
                bgGradient="linear(to-r, blue.400, purple.500)"
                bgClip="text"
              >
                Welcome to AI Assistant
              </Text>
              <Text fontSize="lg" mb={8} color={isDark ? 'gray.400' : 'gray.600'}>
                How can I help you today?
              </Text>
              <VStack spacing={3} fontSize="md" align="start" w="full" maxW="md">
                <Text fontWeight="medium" alignSelf="center">I can help you with:</Text>
                <VStack spacing={2} align="start" w="full">
                  <Text>• Answering your questions</Text>
                  <Text>• Generating creative content</Text>
                  <Text>• Brainstorming ideas</Text>
                  <Text>• Problem-solving</Text>
                </VStack>
              </VStack>
            </Flex>
          ) : (
            <Flex direction="column" gap={6}>
              {messages.map((msg) => (
                <Flex
                  key={msg.id}
                  justify={msg.sender === 'user' ? 'flex-end' : 'flex-start'}
                  animation={`${fadeIn} 0.3s ease-out`}
                >
                  <Box
                    maxW="80%"
                    bg={msg.sender === 'user' 
                      ? (isDark ? 'blue.500' : 'blue.500')
                      : (isDark ? 'gray.800' : 'white')
                    }
                    color={msg.sender === 'user' ? 'white' : (isDark ? 'gray.100' : 'gray.800')}
                    px={4}
                    py={3}
                    borderRadius="2xl"
                    shadow="sm"
                    fontSize="md"
                    position="relative"
                    overflowX="auto"
                    sx={{
                      '& pre': {
                        maxWidth: '100%',
                        overflowX: 'auto',
                      },
                      '& code': {
                        maxWidth: '100%',
                        overflowWrap: 'break-word',
                        whiteSpace: 'pre-wrap',
                      },
                      '& p': {
                        maxWidth: '100%',
                        overflowWrap: 'break-word',
                        wordBreak: 'break-word',
                      },
                      '& table': {
                        maxWidth: '100%',
                        display: 'block',
                        overflowX: 'auto',
                        borderCollapse: 'collapse',
                        '& th, & td': {
                          border: '1px solid',
                          borderColor: isDark ? 'gray.600' : 'gray.200',
                          px: 2,
                          py: 1,
                        },
                      },
                      '& img': {
                        maxWidth: '100%',
                        height: 'auto',
                      },
                      '& ul, & ol': {
                        paddingLeft: '1.5rem',
                        maxWidth: '100%',
                      },
                      '& li': {
                        marginBottom: '0.25rem',
                        overflowWrap: 'break-word',
                      }
                    }}
                    _before={{
                      content: '""',
                      position: 'absolute',
                      bottom: '0',
                      [msg.sender === 'user' ? 'right' : 'left']: '-8px',
                      borderStyle: 'solid',
                      borderWidth: '8px',
                      borderColor: `transparent transparent ${msg.sender === 'user' 
                        ? (isDark ? 'blue.500' : 'blue.500')
                        : (isDark ? 'gray.800' : 'white')
                      } transparent`,
                    }}
                  >
                    {editingMessage?.id === msg.id ? (
                      <Flex direction="column" gap={2}>
                        <Textarea
                          value={editingMessage.text}
                          onChange={(e) => setEditingMessage({ ...editingMessage, text: e.target.value })}
                          bg={isDark ? 'gray.700' : 'white'}
                          border="none"
                          _focus={{ boxShadow: 'none' }}
                          rows={3}
                          resize="none"
                          disabled={loading}
                        />
                        <Flex gap={2} justify="flex-end">
                          <IconButton
                            aria-label="Cancel edit"
                            icon={<FiX />}
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingMessage(null)}
                            disabled={loading}
                          />
                          <IconButton
                            aria-label="Save edit"
                            icon={<FiCheck />}
                            size="sm"
                            colorScheme="green"
                            onClick={() => handleEdit(msg.id, editingMessage.text)}
                            isLoading={loading}
                          />
                        </Flex>
                      </Flex>
                    ) : (
                      <>
                        {msg.sender === 'ai' ? (
                          <Box className="markdown-body" sx={{ maxWidth: '100%' }}>
                            <ReactMarkdown 
                              remarkPlugins={[remarkGfm]}
                              components={{
                                p: ({children}) => (
                                  <Text mb={2} overflowWrap="break-word" wordBreak="break-word">
                                    {children}
                                  </Text>
                                ),
                                a: ({children, href}) => (
                                  <Text
                                    as="a"
                                    href={href}
                                    color={isDark ? 'blue.300' : 'blue.500'}
                                    textDecoration="underline"
                                    _hover={{ opacity: 0.8 }}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    overflowWrap="break-word"
                                    wordBreak="break-word"
                                  >
                                    {children}
                                  </Text>
                                ),
                                pre: ({children}) => {
                                  const code = children?.toString() || '';
                                  return (
                                    <Box
                                      as="pre"
                                      bg={isDark ? 'gray.900' : 'gray.50'}
                                      p={3}
                                      borderRadius="md"
                                      position="relative"
                                      overflowX="auto"
                                      maxWidth="100%"
                                    >
                                      <IconButton
                                        aria-label="Copy code"
                                        icon={copiedCode === code ? <FiCheckCopy /> : <FiCopy />}
                                        size="sm"
                                        position="absolute"
                                        top={2}
                                        right={2}
                                        variant="ghost"
                                        colorScheme={copiedCode === code ? "green" : "gray"}
                                        onClick={() => handleCopyCode(code)}
                                      />
                                      {children}
                                    </Box>
                                  );
                                },
                                code: ({children, className}) => {
                                  // Check if it's inline code by checking if className exists
                                  const isInline = !className;
                                  if (isInline) {
                                    return (
                                      <Text
                                        as="code"
                                        bg={isDark ? 'gray.900' : 'gray.50'}
                                        px={1}
                                        py={0.5}
                                        borderRadius="md"
                                        fontSize="sm"
                                        fontFamily="mono"
                                        display="inline-block"
                                        overflowWrap="break-word"
                                        whiteSpace="pre-wrap"
                                        maxWidth="100%"
                                      >
                                        {children}
                                      </Text>
                                    );
                                  }
                                  
                                  const code = children?.toString() || '';
                                  return (
                                    <Box position="relative">
                                      <Text
                                        as="code"
                                        display="block"
                                        whiteSpace="pre"
                                        overflowX="auto"
                                        fontFamily="mono"
                                        fontSize="sm"
                                        p={2}
                                        borderRadius="md"
                                        bg={isDark ? 'gray.900' : 'gray.50'}
                                      >
                                        {children}
                                      </Text>
                                      <IconButton
                                        aria-label="Copy code"
                                        icon={copiedCode === code ? <FiCheckCopy /> : <FiCopy />}
                                        size="xs"
                                        position="absolute"
                                        top={2}
                                        right={2}
                                        variant="ghost"
                                        colorScheme={copiedCode === code ? "green" : "gray"}
                                        onClick={() => handleCopyCode(code)}
                                      />
                                    </Box>
                                  );
                                },
                                table: ({children}) => (
                                  <Box overflowX="auto" maxWidth="100%" my={4}>
                                    <Box as="table" width="full" borderWidth="1px">
                                      {children}
                                    </Box>
                                  </Box>
                                ),
                              }}
                            >
                              {msg.text}
                            </ReactMarkdown>
                          </Box>
                        ) : (
                          <Flex align="center" gap={2}>
                            <Text 
                              flex="1"
                              whiteSpace="pre-wrap"
                              overflowWrap="break-word"
                              wordBreak="break-word"
                            >
                              {msg.text}
                            </Text>
                            <Popover>
                              <PopoverTrigger>
                                <IconButton
                                  aria-label="Edit message"
                                  icon={<FiEdit2 size="1em" />}
                                  size="xs"
                                  variant="ghost"
                                  opacity={0}
                                  _groupHover={{ opacity: 1 }}
                                  color="white"
                                  _hover={{ bg: 'whiteAlpha.300' }}
                                />
                              </PopoverTrigger>
                              <PopoverContent width="auto">
                                <PopoverArrow />
                                <PopoverBody>
                                  <Button
                                    size="sm"
                                    leftIcon={<FiEdit2 />}
                                    onClick={() => setEditingMessage({ id: msg.id, text: msg.text })}
                                  >
                                    Edit message
                                  </Button>
                                </PopoverBody>
                              </PopoverContent>
                            </Popover>
                          </Flex>
                        )}
                      </>
                    )}
                  </Box>
                </Flex>
              ))}
              <div ref={messagesEndRef} />
            </Flex>
          )}
        </Box>

        {/* Input Area */}
        <Box
          p={4}
          bg={isDark ? 'gray.800' : 'white'}
          borderTop="1px"
          borderColor={isDark ? 'gray.700' : 'gray.200'}
        >
          <Box maxW="3xl" mx="auto">
            <form onSubmit={handleSubmit}>
              <Flex gap={3}>
                <Box
                  flex={1}
                  bg={isDark ? 'gray.700' : 'gray.100'}
                  borderRadius="full"
                  position="relative"
                  transition="all 0.2s"
                  _hover={{
                    bg: isDark ? 'gray.600' : 'gray.200',
                  }}
                >
                  <Textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Type your message..."
                    pr="12"
                    py="3"
                    px="6"
                    minH="12"
                    maxH="36"
                    resize="none"
                    bg="transparent"
                    border="none"
                    color={isDark ? 'white' : 'black'}
                    fontSize="md"
                    _focus={{
                      boxShadow: 'none',
                    }}
                    _placeholder={{
                      color: isDark ? 'gray.400' : 'gray.500',
                    }}
                    disabled={loading}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSubmit(e);
                      }
                    }}
                  />
                </Box>
                <IconButton
                  aria-label="Send message"
                  icon={<FiSend />}
                  isLoading={loading}
                  type="submit"
                  colorScheme="blue"
                  borderRadius="full"
                  size="lg"
                  disabled={!message.trim() || loading}
                  _hover={{
                    transform: 'translateY(-1px)',
                    shadow: 'md'
                  }}
                  transition="all 0.2s"
                />
              </Flex>
              <Text
                fontSize="xs"
                color={isDark ? 'gray.500' : 'gray.500'}
                textAlign="center"
                mt={2}
              >
                AI Assistant may produce inaccurate information. Consider checking important information.
              </Text>
            </form>
          </Box>
        </Box>
      </Flex>
    </Flex>
  );
}; 