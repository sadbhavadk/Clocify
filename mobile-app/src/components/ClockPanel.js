import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useClock } from '../hooks/useClock';

export function ClockPanel() {
  const { time, date } = useClock();

  return (
    <View style={styles.container}>
      <Text style={styles.time} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
      <Text style={styles.date}>{date}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 58,
    paddingRight: 24,
    paddingTop: 20,
    paddingBottom: 32,
  },
  time: {
    color: '#fbf7f3',
    fontSize: 112,
    fontFamily: 'Montserrat_400Regular',
    fontWeight: '400',
    letterSpacing: 6,
    lineHeight: 122,
  },
  date: {
    marginTop: 16,
    color: 'rgba(255,255,255,0.50)',
    fontSize: 19,
    fontFamily: 'Montserrat_200ExtraLight',
    fontWeight: '200',
    letterSpacing: 3.8,
  },
});
