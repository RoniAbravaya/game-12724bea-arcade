import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions, Animated, AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LEVELS } from '../config/levels';

interface GameScreenProps {
  onGameOver: (score: number, coinsCollected: number) => void;
  onBackToMenu: () => void;
}

interface Player {
  x: number;
  y: number;
  velocityY: number;
  isJumping: boolean;
  width: number;
  height: number;
}

interface Obstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'asteroid' | 'alien';
}

interface Coin {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  collected: boolean;
}

interface GameState {
  player: Player;
  obstacles: Obstacle[];
  coins: Coin[];
  score: number;
  lives: number;
  coinsCollected: number;
  currentLevel: number;
  isPlaying: boolean;
  isPaused: boolean;
  gameSpeed: number;
  levelComplete: boolean;
}

const SCREEN_WIDTH = Dimensions.get('window').width;
const SCREEN_HEIGHT = Dimensions.get('window').height;
const GRAVITY = 0.8;
const JUMP_FORCE = -15;
const GROUND_HEIGHT = 100;
const PLAYER_SIZE = 40;

const GameScreen: React.FC<GameScreenProps> = ({ onGameOver, onBackToMenu }) => {
  const [gameState, setGameState] = useState<GameState>({
    player: {
      x: 50,
      y: SCREEN_HEIGHT - GROUND_HEIGHT - PLAYER_SIZE,
      velocityY: 0,
      isJumping: false,
      width: PLAYER_SIZE,
      height: PLAYER_SIZE,
    },
    obstacles: [],
    coins: [],
    score: 0,
    lives: 5,
    coinsCollected: 0,
    currentLevel: 1,
    isPlaying: true,
    isPaused: false,
    gameSpeed: 3,
    levelComplete: false,
  });

  const gameLoopRef = useRef<NodeJS.Timeout | null>(null);
  const obstacleSpawnRef = useRef<NodeJS.Timeout | null>(null);
  const coinSpawnRef = useRef<NodeJS.Timeout | null>(null);
  const appState = useRef(AppState.currentState);

  // Handle app state changes for pause/resume functionality
  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
        // App has come to foreground - resume if was playing
        if (gameState.isPlaying && !gameState.isPaused) {
          resumeGame();
        }
      } else if (nextAppState.match(/inactive|background/)) {
        // App is going to background - pause game
        pauseGame();
      }
      appState.current = nextAppState;
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription?.remove();
  }, [gameState.isPlaying, gameState.isPaused]);

  // Initialize game loop
  useEffect(() => {
    if (gameState.isPlaying && !gameState.isPaused) {
      startGameLoop();
      startObstacleSpawning();
      startCoinSpawning();
    } else {
      stopGameLoop();
    }

    return () => {
      stopGameLoop();
    };
  }, [gameState.isPlaying, gameState.isPaused, gameState.currentLevel]);

  const startGameLoop = (): void => {
    if (gameLoopRef.current) return;
    
    gameLoopRef.current = setInterval(() => {
      setGameState(prevState => {
        if (!prevState.isPlaying || prevState.isPaused) return prevState;
        
        const newState = { ...prevState };
        
        // Update player physics
        newState.player = updatePlayer(newState.player);
        
        // Update obstacles
        newState.obstacles = updateObstacles(newState.obstacles, newState.gameSpeed);
        
        // Update coins
        newState.coins = updateCoins(newState.coins, newState.gameSpeed);
        
        // Check collisions
        const collisionResult = checkCollisions(newState.player, newState.obstacles, newState.coins);
        
        if (collisionResult.hitObstacle) {
          newState.lives -= 1;
          if (newState.lives <= 0) {
            newState.isPlaying = false;
            onGameOver(newState.score, newState.coinsCollected);
            return newState;
          }
          // Remove the obstacle that was hit to prevent multiple hits
          newState.obstacles = newState.obstacles.filter(obs => obs.id !== collisionResult.obstacleId);
        }
        
        if (collisionResult.coinsHit.length > 0) {
          newState.coinsCollected += collisionResult.coinsHit.length;
          newState.score += collisionResult.coinsHit.length * 10;
          // Mark coins as collected
          newState.coins = newState.coins.map(coin => 
            collisionResult.coinsHit.includes(coin.id) 
              ? { ...coin, collected: true }
              : coin
          );
        }
        
        // Update score based on survival
        newState.score += 1;
        
        // Check level completion
        const currentLevelConfig = LEVELS[newState.currentLevel - 1];
        if (newState.score >= currentLevelConfig.targetScore) {
          newState.levelComplete = true;
          newState.isPlaying = false;
        }
        
        return newState;
      });
    }, 16); // 60 FPS
  };

  const stopGameLoop = (): void => {
    if (gameLoopRef.current) {
      clearInterval(gameLoopRef.current);
      gameLoopRef.current = null;
    }
    if (obstacleSpawnRef.current) {
      clearInterval(obstacleSpawnRef.current);
      obstacleSpawnRef.current = null;
    }
    if (coinSpawnRef.current) {
      clearInterval(coinSpawnRef.current);
      coinSpawnRef.current = null;
    }
  };

  const startObstacleSpawning = (): void => {
    if (obstacleSpawnRef.current) return;
    
    const currentLevelConfig = LEVELS[gameState.currentLevel - 1];
    
    obstacleSpawnRef.current = setInterval(() => {
      setGameState(prevState => {
        if (!prevState.isPlaying || prevState.isPaused) return prevState;
        
        const newObstacle: Obstacle = {
          id: Date.now().toString() + Math.random(),
          x: SCREEN_WIDTH,
          y: SCREEN_HEIGHT - GROUND_HEIGHT - 60,
          width: 50,
          height: 60,
          type: Math.random() > 0.5 ? 'asteroid' : 'alien',
        };
        
        return {
          ...prevState,
          obstacles: [...prevState.obstacles, newObstacle],
        };
      });
    }, currentLevelConfig.obstacleSpawnRate);
  };

  const startCoinSpawning = (): void => {
    if (coinSpawnRef.current) return;
    
    coinSpawnRef.current = setInterval(() => {
      setGameState(prevState => {
        if (!prevState.isPlaying || prevState.isPaused) return prevState;
        
        const newCoin: Coin = {
          id: Date.now().toString() + Math.random(),
          x: SCREEN_WIDTH,
          y: Math.random() * (SCREEN_HEIGHT - GROUND_HEIGHT - 200) + 50,
          width: 30,
          height: 30,
          collected: false,
        };
        
        return {
          ...prevState,
          coins: [...prevState.coins, newCoin],
        };
      });
    }, 2000); // Spawn coin every 2 seconds
  };

  const updatePlayer = (player: Player): Player => {
    const newPlayer = { ...player };
    
    // Apply gravity
    newPlayer.velocityY += GRAVITY;
    newPlayer.y += newPlayer.velocityY;
    
    // Ground collision
    const groundY = SCREEN_HEIGHT - GROUND_HEIGHT - newPlayer.height;
    if (newPlayer.y >= groundY) {
      newPlayer.y = groundY;
      newPlayer.velocityY = 0;
      newPlayer.isJumping = false;
    }
    
    // Screen bounds
    if (newPlayer.y < 0) {
      newPlayer.y = 0;
      newPlayer.velocityY = 0;
    }
    
    return newPlayer;
  };

  const updateObstacles = (obstacles: Obstacle[], speed: number): Obstacle[] => {
    return obstacles
      .map(obstacle => ({
        ...obstacle,
        x: obstacle.x - speed,
      }))
      .filter(obstacle => obstacle.x + obstacle.width > -50); // Remove off-screen obstacles
  };

  const updateCoins = (coins: Coin[], speed: number): Coin[] => {
    return coins
      .map(coin => ({
        ...coin,
        x: coin.x - speed,
      }))
      .filter(coin => coin.x + coin.width > -50 && !coin.collected); // Remove off-screen and collected coins
  };

  const checkCollisions = (
    player: Player, 
    obstacles: Obstacle[], 
    coins: Coin[]
  ): { hitObstacle: boolean; obstacleId?: string; coinsHit: string[] } => {
    const result = { hitObstacle: false, obstacleId: undefined, coinsHit: [] as string[] };
    
    // Check obstacle collisions
    for (const obstacle of obstacles) {
      if (
        player.x < obstacle.x + obstacle.width &&
        player.x + player.width > obstacle.x &&
        player.y < obstacle.y + obstacle.height &&
        player.y + player.height > obstacle.y
      ) {
        result.hitObstacle = true;
        result.obstacleId = obstacle.id;
        break;
      }
    }
    
    // Check coin collisions
    for (const coin of coins) {
      if (
        !coin.collected &&
        player.x < coin.x + coin.width &&
        player.x + player.width > coin.x &&
        player.y < coin.y + coin.height &&
        player.y + player.height > coin.y
      ) {
        result.coinsHit.push(coin.id);
      }
    }
    
    return result;
  };

  const handleJump = (): void => {
    if (!gameState.isPlaying || gameState.isPaused) return;
    
    setGameState(prevState => {
      const newPlayer = { ...prevState.player };
      
      // Allow jumping if on ground or double jump
      if (!newPlayer.isJumping || newPlayer.y >= SCREEN_HEIGHT - GROUND_HEIGHT - newPlayer.height - 5) {
        newPlayer.velocityY = JUMP_FORCE;
        newPlayer.isJumping = true;
      }
      
      return {
        ...prevState,
        player: newPlayer,
      };
    });
  };

  const pauseGame = (): void => {
    setGameState(prevState => ({ ...prevState, isPaused: true }));
  };

  const resumeGame = (): void => {
    setGameState(prevState => ({ ...prevState, isPaused: false }));
  };

  const nextLevel = (): void => {
    if (gameState.currentLevel < LEVELS.length) {
      setGameState(prevState => ({
        ...prevState,
        currentLevel: prevState.currentLevel + 1,
        levelComplete: false,
        isPlaying: true,
        gameSpeed: LEVELS[prevState.currentLevel].gameSpeed,
        obstacles: [],
        coins: [],
      }));
    } else {
      // Game completed
      onGameOver(gameState.score, gameState.coinsCollected);
    }
  };

  const restartLevel = (): void => {
    setGameState(prevState => ({
      ...prevState,
      player: {
        x: 50,
        y: SCREEN_HEIGHT - GROUND_HEIGHT - PLAYER_SIZE,
        velocityY: 0,
        isJumping: false,
        width: PLAYER_SIZE,
        height: PLAYER_SIZE,
      },
      obstacles: [],
      coins: [],
      isPlaying: true,
      isPaused: false,
      levelComplete: false,
    }));
  };

  // Render game objects
  const renderPlayer = (): JSX.Element => (
    <View
      style={[
        styles.player,
        {
          left: gameState.player.x,
          top: gameState.player.y,
        }
      ]}
    />
  );

  const renderObstacles = (): JSX.Element[] => {
    return gameState.obstacles.map(obstacle => (
      <View
        key={obstacle.id}
        style={[
          obstacle.type === 'asteroid' ? styles.asteroid : styles.alien,
          {
            left: obstacle.x,
            top: obstacle.y,
            width: obstacle.width,
            height: obstacle.height,
          }
        ]}
      />
    ));
  };

  const renderCoins = (): JSX.Element[] => {
    return gameState.coins.map(coin => (
      <View
        key={coin.id}
        style={[
          styles.coin,
          {
            left: coin.x,
            top: coin.y,
            width: coin.width,
            height: coin.height,
          }
        ]}
      />
    ));
  };

  const renderStars = (): JSX.Element[] => {
    const stars: JSX.Element[] = [];
    for (let i = 0; i < 30; i++) {
      stars.push(
        <View
          key={i}
          style={[
            styles.star,
            {
              left: (i * 50) % SCREEN_WIDTH,
              top: Math.random() * (SCREEN_HEIGHT - 200),
              opacity: Math.random() * 0.8 + 0.2,
            }
          ]}
        />
      );
    }
    return stars;
  };

  // Pause overlay
  if (gameState.isPaused) {
    return (
      <View style={styles.container}>
        <View style={styles.pauseOverlay}>
          <Text style={styles.pauseText}>GAME PAUSED</Text>
          <TouchableOpacity style={styles.button} onPress={resumeGame}>
            <Text style={styles.buttonText}>RESUME</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={onBackToMenu}>
            <Text style={styles.buttonText}>MAIN MENU</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Level complete overlay
  if (gameState.levelComplete) {
    return (
      <View style={styles.container}>
        <View style={styles.levelCompleteOverlay}>
          <Text style={styles.levelCompleteText}>LEVEL {gameState.currentLevel} COMPLETE!</Text>
          <Text style={styles.scoreText}>Score: {gameState.score}</Text>
          <Text style={styles.scoreText}>Coins: {gameState.coinsCollected}</Text>
          
          {gameState.currentLevel < LEVELS.length ? (
            <TouchableOpacity style={styles.button} onPress={nextLevel}>
              <Text style={styles.buttonText}>NEXT LEVEL</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.button} onPress={() => onGameOver(gameState.score, gameState.coinsCollected)}>
              <Text style={styles.buttonText}>GAME COMPLETE!</Text>
            </TouchableOpacity>
          )}
          
          <TouchableOpacity style={styles.button} onPress={onBackToMenu}>
            <Text style={styles.buttonText}>MAIN MENU</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Background stars */}
      <View style={styles.starField}>
        {renderStars()}
      </View>
      
      {/* Game UI */}
      <View style={styles.ui}>
        <View style={styles.topUI}>
          <Text style={styles.uiText}>Level: {gameState.currentLevel}</Text>
          <Text style={styles.uiText}>Score: {gameState.score}</Text>
          <Text style={styles.uiText}>Lives: {gameState.lives}</Text>
          <Text style={styles.uiText}>Coins: {gameState.coinsCollected}</Text>
        </View>
        
        <View style={styles.topRightUI}>
          <TouchableOpacity style={styles.pauseButton} onPress={pauseGame}>
            <Text style={styles.pauseButtonText}>⏸</Text>
          </TouchableOpacity>
        </View>
      </View>
      
      {/* Game objects */}
      <View style={styles.gameArea}>
        {renderPlayer()}
        {renderObstacles()}
        {renderCoins()}
      </View>
      
      {/* Ground */}
      <View style={styles.ground} />
      
      {/* Jump button */}
      <TouchableOpacity style={styles.jumpButton} onPress={handleJump}>
        <Text style={styles.jumpButtonText}>JUMP</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000011',
  },
  starField: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  star: {
    position: 'absolute',
    width: 2,
    height: 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 1,
  },
  ui: {
    position: 'absolute',
    top: 50,
    left: 0,
    right: 0,
    zIndex: 100,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  topUI: {
    flex: 1,
  },
  topRightUI: {
    alignItems: 'flex-end',
  },
  uiText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginVertical: 2,
  },
  pauseButton: {
    backgroundColor: 'rgba(0, 255, 255, 0.3)',
    padding: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#00FFFF',
  },
  pauseButtonText: {
    color: '#FFFFFF',
    fontSize: 20,
  },
  gameArea: {
    flex: 1,
    position: 'relative',
  },
  player: {
    position: 'absolute',
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    backgroundColor: '#00FFFF',
    borderRadius: PLAYER_SIZE / 2,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  asteroid: {
    position: 'absolute',
    backgroundColor: '#8B4513',
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#A0522D',
  },
  alien: {
    position: 'absolute',
    backgroundColor: '#FF4500',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FF6347',
  },
  coin: {
    position: 'absolute',
    backgroundColor: '#FFD700',
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#FFA500',
  },
  ground: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: GROUND_HEIGHT,
    backgroundColor: '#2F4F4F',
    borderTopWidth: 2,
    borderTopColor: '#708090',
  },
  jumpButton: {
    position: 'absolute',
    bottom: 120,
    right: 20,
    backgroundColor: '#0080FF',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#00FFFF',
  },
  jumpButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  pauseOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  pauseText: {
    fontSize: 32,
    color: '#00FFFF',
    fontWeight: 'bold',
    marginBottom: 40,
  },
  levelCompleteOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
  },
  levelCompleteText: {
    fontSize: 28,
    color: '#00FF00',
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  scoreText: {
    fontSize: 18,
    color: '#FFFFFF',
    marginVertical: 5,
  },
  button: {
    backgroundColor: '#0080FF',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    marginVertical: 10,
    borderWidth: 2,
    borderColor: '#00FFFF',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});

export default GameScreen;