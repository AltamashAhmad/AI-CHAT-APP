import { useState } from 'react';
import {
  Box,
  Button,
  FormControl,
  FormLabel,
  Input,
  VStack,
  Text,
  useToast,
  Link,
  Heading,
  useColorMode,
  InputGroup,
  InputRightElement,
  IconButton,
  Flex,
  Image,
} from '@chakra-ui/react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { FirebaseError } from 'firebase/app';
import { FiEye, FiEyeOff } from 'react-icons/fi';

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { colorMode } = useColorMode();
  const isDark = colorMode === 'dark';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      setLoading(true);
      await login(email, password);
      navigate('/chat');
    } catch (error) {
      let errorMessage = 'Failed to login';
      if (error instanceof FirebaseError) {
        switch (error.code) {
          case 'auth/invalid-email':
            errorMessage = 'Invalid email address';
            break;
          case 'auth/user-disabled':
            errorMessage = 'This account has been disabled';
            break;
          case 'auth/user-not-found':
            errorMessage = 'No account found with this email';
            break;
          case 'auth/wrong-password':
            errorMessage = 'Incorrect password';
            break;
          case 'auth/too-many-requests':
            errorMessage = 'Too many failed attempts. Please try again later.';
            break;
          case 'auth/operation-not-allowed':
            errorMessage = 'Email/password accounts are not enabled. Please contact support.';
            break;
        }
      }
      toast({
        title: 'Error',
        description: errorMessage,
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Flex minH="100vh" w="100vw" align="center" justify="center" bg={isDark ? 'gray.900' : 'gray.50'}>
      <Box
        w={{ base: "95%", sm: "400px" }}
        p={6}
        borderWidth={1}
        borderRadius="xl"
        boxShadow="2xl"
        bg={isDark ? 'gray.800' : 'white'}
        borderColor={isDark ? 'gray.700' : 'gray.200'}
      >
        <VStack spacing={6} align="stretch">
          <VStack spacing={3} align="center">
            <Image
              src="/ai-chat-logo.png"
              alt="AI Chat Logo"
              boxSize="64px"
              fallback={
                <Box
                  w="64px"
                  h="64px"
                  borderRadius="full"
                  bg="blue.500"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                >
                  <Text fontSize="xl" color="white" fontWeight="bold">
                    AI
                  </Text>
                </Box>
              }
            />
            <Heading
              size="lg"
              textAlign="center"
              color={isDark ? 'white' : 'gray.700'}
            >
              Welcome Back
            </Heading>
            <Text
              fontSize="sm"
              color={isDark ? 'gray.400' : 'gray.600'}
              textAlign="center"
            >
              Sign in to continue to AI Chat
            </Text>
          </VStack>

          <VStack as="form" spacing={4} onSubmit={handleSubmit}>
            <FormControl id="email" isRequired>
              <FormLabel color={isDark ? 'gray.300' : 'gray.700'}>
                Email address
              </FormLabel>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                size="md"
                bg={isDark ? 'gray.700' : 'white'}
                borderColor={isDark ? 'gray.600' : 'gray.300'}
                _hover={{
                  borderColor: isDark ? 'gray.500' : 'gray.400',
                }}
                _focus={{
                  borderColor: 'blue.500',
                  boxShadow: '0 0 0 1px var(--chakra-colors-blue-500)',
                }}
              />
            </FormControl>

            <FormControl id="password" isRequired>
              <FormLabel color={isDark ? 'gray.300' : 'gray.700'}>
                Password
              </FormLabel>
              <InputGroup size="md">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  bg={isDark ? 'gray.700' : 'white'}
                  borderColor={isDark ? 'gray.600' : 'gray.300'}
                  _hover={{
                    borderColor: isDark ? 'gray.500' : 'gray.400',
                  }}
                  _focus={{
                    borderColor: 'blue.500',
                    boxShadow: '0 0 0 1px var(--chakra-colors-blue-500)',
                  }}
                />
                <InputRightElement>
                  <IconButton
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    icon={showPassword ? <FiEyeOff /> : <FiEye />}
                    onClick={() => setShowPassword(!showPassword)}
                    variant="ghost"
                    colorScheme={isDark ? 'gray' : 'blue'}
                    size="sm"
                  />
                </InputRightElement>
              </InputGroup>
            </FormControl>

            <Button
              type="submit"
              colorScheme="blue"
              size="md"
              width="full"
              isLoading={loading}
              loadingText="Signing in..."
              fontSize="md"
              height="40px"
              _hover={{
                transform: 'translateY(-1px)',
                boxShadow: 'lg',
              }}
              transition="all 0.2s"
            >
              Sign In
            </Button>
          </VStack>

          <Text
            textAlign="center"
            color={isDark ? 'gray.400' : 'gray.600'}
            fontSize="sm"
          >
            Need an account?{' '}
            <Link
              as={RouterLink}
              to="/signup"
              color="blue.500"
              fontWeight="semibold"
              _hover={{
                textDecoration: 'none',
                color: 'blue.600',
              }}
            >
              Sign Up
            </Link>
          </Text>
        </VStack>
      </Box>
    </Flex>
  );
}; 