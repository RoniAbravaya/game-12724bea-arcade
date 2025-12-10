import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions, ImageBackground } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface MenuScreenProps {
  onStartGame: () => void;
  onOpenShop: () => void;
}

interface GameStats {
  highScore: number;
  totalCoins: number;
  levelsCompleted: number;
}

const MenuScreen: React.FC<MenuScreenProps> = ({ onStartGame, onOpenShop }) => {
  const [gameStats, setGameStats] = useState<GameStats>({
    highScore: 0,
    totalCoins: 0,
    levelsCompleted: 0
  });

  // Load saved game statistics on component mount
  useEffect(() => {
    loadGameStats();
  }, []);

  const loadGameStats = async (): Promise<void> => {
    try {
      const savedStats = await AsyncStorage.getItem('gameStats');
      if (savedStats) {
        setGameStats(JSON.parse(savedStats));
      }
    } catch (error) {
      console.error('Failed to load game stats:', error);
    }
  };

  // Create animated stars background effect
  const renderStars = (): JSX.Element[] => {
    const stars: JSX.Element[] = [];
    for (let i = 0; i < 50; i++) {
      stars.push(
        <View
          key={i}
          style={[
            styles.star,
            {
              left: Math.random() * Dimensions.get('window').width,
              top: Math.random() * Dimensions.get('window').height,
              opacity: Math.random() * 0.8 + 0.2,
            }
          ]}
        />
      );
    }
    return stars;
  };

  return (
    <View style={styles.container}>
      {/* Animated star field background */}
      <View style={styles.starField}>
        {renderStars()}
      </View>
      
      {/* Main menu content */}
      <View style={styles.content}>
        <Text style={styles.title}>SPACE JUMPER</Text>
        <Text style={styles.subtitle}>Cosmic Adventure</Text>
        
        {/* Game statistics display */}
        <View style={styles.statsContainer}>
          <Text style={styles.statText}>High Score: {gameStats.highScore}</Text>
          <Text style={styles.statText}>Coins: {gameStats.totalCoins}</Text>
          <Text style={styles.statText}>Levels Completed: {gameStats.levelsCompleted}</Text>
        </View>
        
        {/* Menu buttons */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity style={styles.button} onPress={onStartGame}>
            <Text style={styles.buttonText}>START GAME</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.button} onPress={onOpenShop}>
            <Text style={styles.buttonText}>SHOP</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.button} onPress={loadGameStats}>
            <Text style={styles.buttonText}>REFRESH STATS</Text>
          </TouchableOpacity>
        </View>
      </View>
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
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#00FFFF',
    textAlign: 'center',
    marginBottom: 10,
    textShadowColor: '#0080FF',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  subtitle: {
    fontSize: 18,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 40,
    opacity: 0.8,
  },
  statsContainer: {
    backgroundColor: 'rgba(0, 255, 255, 0.1)',
    padding: 20,
    borderRadius: 10,
    marginBottom: 40,
    borderWidth: 1,
    borderColor: '#00FFFF',
  },
  statText: {
    fontSize: 16,
    color: '#FFFFFF',
    textAlign: 'center',
    marginVertical: 2,
  },
  buttonContainer: {
    width: '100%',
    alignItems: 'center',
  },
  button: {
    backgroundColor: '#0080FF',
    paddingHorizontal: 40,
    paddingVertical: 15,
    borderRadius: 25,
    marginVertical: 10,
    minWidth: 200,
    borderWidth: 2,
    borderColor: '#00FFFF',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});

export default MenuScreen;