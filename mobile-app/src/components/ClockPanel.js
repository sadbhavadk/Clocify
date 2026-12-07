import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useClock } from '../hooks/useClock';

export function ClockPanel() {
  const { time, dayLabel, dateNumber, monthLabel } = useClock();

  return (
    <View style={styles.container}>
      <Text style={styles.time} adjustsFontSizeToFit minimumFontScale={0.64} numberOfLines={1}>
        {time}
      </Text>
      <Text style={styles.date}>
        <Text style={styles.dateWord}>{dayLabel}</Text>
        <Text style={styles.datePunctuation}>, </Text>
        <Text style={styles.dateNumber}>{dateNumber}</Text>
        <Text style={styles.datePunctuation}> </Text>
        <Text style={styles.dateWord}>{monthLabel}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 50,
    paddingRight: 22,
    paddingTop: 20,
    paddingBottom: 24,
  },
  time: {
    color: '#fbf7f3',
    fontSize: 150,
    fontFamily: 'Montserrat_400Regular',
    fontWeight: '400',
    letterSpacing: 9.5,
    lineHeight: 158,
  },
  date: {
    marginTop: 12,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'left',
  },
  dateWord: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 23,
    fontFamily: 'Montserrat_200ExtraLight',
    fontWeight: '200',
    letterSpacing: 1.9,
  },
  datePunctuation: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 20,
    fontFamily: 'Montserrat_200ExtraLight',
    fontWeight: '200',
    letterSpacing: 1.6,
  },
  dateNumber: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 20,
    fontFamily: 'Montserrat_200ExtraLight',
    fontWeight: '200',
    letterSpacing: 4,
  },
});
