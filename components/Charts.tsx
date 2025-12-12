import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ThemedText } from '../components/ThemedText';
import { useColorScheme } from '../hooks/useColorScheme';

// Tipo para los datos de un gráfico de barras
interface BarChartData {
  labels: string[];
  datasets: {
    data: number[];
    colors?: string[];
    label?: string;
  }[];
}

// Tipo para los datos de un gráfico de pastel
interface PieChartData {
  labels: string[];
  data: number[];
  colors?: string[];
}

// Tipo para los datos de una gráfico de líneas
interface LineChartData {
  labels: string[];
  datasets: {
    data: number[];
    color?: string;
    label?: string;
  }[];
}

// Componente de gráfico de barras
export const BarChart: React.FC<{
  data: BarChartData;
  height?: number;
  width?: number;
  showValues?: boolean;
  horizontal?: boolean;
  style?: any;
  showLegend?: boolean;
}> = ({
  data,
  height = 200,
  width,
  showValues = true,
  horizontal = false,
  style = {},
  showLegend = false
}) => {
  const colorScheme = useColorScheme();
  const isLight = colorScheme === 'light';
  
  const defaultColors = ['#4CAF50', '#2196F3', '#FFC107', '#E91E63', '#9C27B0', '#00BCD4'];
  
  // Determinar el valor máximo para escalar las barras
  const maxValue = Math.max(
    ...data.datasets.map(dataset => Math.max(...dataset.data)),
    1 // Mínimo para evitar división por cero
  );
  
  const containerStyle = {
    height,
    width: width || '100%',
    ...style
  };
  
  return (
    <View>
      <View style={[styles.barChartContainer, containerStyle]}>
        {/* Renderizar ejes */}
        <View style={styles.axisY}>
          {[0, maxValue / 2, maxValue].map((value, index) => (
            <ThemedText key={index} style={styles.axisLabel}>
              {Math.round(value)}
            </ThemedText>
          ))}
        </View>
        
        {/* Renderizar barras */}
        <View style={styles.chartContent}>
          {horizontal ? (
            // Barras horizontales
            <View style={styles.horizontalChart}>
              {data.labels.map((label, labelIndex) => (
                <View key={labelIndex} style={styles.horizontalBarGroup}>
                  <ThemedText style={styles.barLabel}>{label}</ThemedText>
                  <View style={styles.horizontalBarsContainer}>
                    {data.datasets.map((dataset, datasetIndex) => {
                      const value = dataset.data[labelIndex] || 0;
                      const color = dataset.colors && dataset.colors[labelIndex] 
                        ? dataset.colors[labelIndex]
                        : defaultColors[datasetIndex % defaultColors.length];
                        
                      return (
                        <View key={datasetIndex} style={styles.horizontalBarWrapper}>
                          <View 
                            style={[
                              styles.horizontalBar, 
                              {
                                width: `${(value / maxValue) * 100}%`,
                                backgroundColor: color
                              }
                            ]} 
                          />
                          {showValues && (
                            <ThemedText style={styles.barValue}>
                              {value.toLocaleString()}
                            </ThemedText>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            // Barras verticales
            <View style={styles.verticalChart}>
              {data.labels.map((label, labelIndex) => (
                <View key={labelIndex} style={styles.barGroup}>
                  {data.datasets.map((dataset, datasetIndex) => {
                    const value = dataset.data[labelIndex] || 0;
                    const color = dataset.colors && dataset.colors[labelIndex] 
                      ? dataset.colors[labelIndex]
                      : defaultColors[datasetIndex % defaultColors.length];
                      
                    return (
                      <View key={datasetIndex} style={styles.barContainer}>
                        <View 
                          style={[
                            styles.bar, 
                            {
                              height: `${(value / maxValue) * 100}%`,
                              backgroundColor: color
                            }
                          ]} 
                        />
                      </View>
                    );
                  })}
                  <ThemedText style={styles.barLabel} numberOfLines={1}>
                    {label}
                  </ThemedText>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
      
      {/* Mostrar leyenda si es necesario */}
      {showLegend && (
        <View style={styles.legend}>
          {data.datasets.map((dataset, index) => (
            <View key={index} style={styles.legendItem}>
              <View 
                style={[
                  styles.legendColor, 
                  {
                    backgroundColor: defaultColors[index % defaultColors.length]
                  }
                ]}
              />
              <ThemedText style={styles.legendLabel}>
                {dataset.label || `Dataset ${index + 1}`}
              </ThemedText>
            </View>
          ))}
        </View>
      )}
      
      {/* Mostrar valores si es necesario */}
      {showValues && !horizontal && (
        <View style={styles.valuesContainer}>
          {data.labels.map((label, labelIndex) => (
            <View key={labelIndex} style={styles.valueGroup}>
              {data.datasets.map((dataset, datasetIndex) => {
                const value = dataset.data[labelIndex] || 0;
                
                return (
                  <View key={datasetIndex} style={styles.valueContainer}>
                    <ThemedText style={styles.value}>
                      {value.toLocaleString()}
                    </ThemedText>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

// Componente para gráfico de pastel
export const PieChart: React.FC<{
  data: PieChartData;
  size?: number;
  showLabels?: boolean;
  showValues?: boolean;
  showPercentages?: boolean;
  style?: any;
}> = ({
  data,
  size = 200,
  showLabels = true,
  showValues = true,
  showPercentages = true,
  style = {}
}) => {
  const defaultColors = ['#4CAF50', '#2196F3', '#FFC107', '#E91E63', '#9C27B0', '#00BCD4'];
  
  // Calcular el total para los porcentajes
  const total = data.data.reduce((sum, value) => sum + value, 0);
  
  // Para gráficos de pastel en React Native sin librerías, usamos una aproximación visual
  // con sectores predefinidos (en una aplicación real usaríamos react-native-svg)
  
  return (
    <View style={[styles.pieContainer, { width: size, height: size }, style]}>
      <View style={[styles.pieChart, { width: size, height: size }]}>
        {data.data.map((value, index) => {
          const color = data.colors && data.colors[index] 
            ? data.colors[index]
            : defaultColors[index % defaultColors.length];
            
          const percentage = (value / total) * 100;
          
          // Esto es una simplificación - en una app real usaríamos SVG para dibujar sectores precisos
          return (
            <View 
              key={index}
              style={[
                styles.pieSector,
                {
                  backgroundColor: color,
                  width: size * 0.3,
                  height: size * 0.3,
                  top: size * (index % 3 * 0.3),
                  left: size * (Math.floor(index / 3) * 0.3)
                }
              ]}
            />
          );
        })}
      </View>
      
      {/* Leyenda del gráfico */}
      <View style={styles.pieLegend}>
        {data.labels.map((label, index) => {
          const color = data.colors && data.colors[index] 
            ? data.colors[index]
            : defaultColors[index % defaultColors.length];
            
          const value = data.data[index];
          const percentage = (value / total) * 100;
          
          return (
            <View key={index} style={styles.legendItem}>
              <View style={[styles.legendColor, { backgroundColor: color }]} />
              <View style={styles.legendTextContainer}>
                {showLabels && (
                  <ThemedText style={styles.legendLabelPie}>{label}</ThemedText>
                )}
                {showValues && (
                  <ThemedText style={styles.legendValue}>{value.toLocaleString()}</ThemedText>
                )}
                {showPercentages && (
                  <ThemedText style={styles.legendPercentage}>{percentage.toFixed(1)}%</ThemedText>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

// Componente para gráfico de líneas
export const LineChart: React.FC<{
  data: LineChartData;
  height?: number;
  width?: number;
  showDots?: boolean;
  showValues?: boolean;
  style?: any;
  showLegend?: boolean;
}> = ({
  data,
  height = 200,
  width,
  showDots = true,
  showValues = false,
  style = {},
  showLegend = true
}) => {
  const defaultColors = ['#4CAF50', '#2196F3', '#FFC107', '#E91E63', '#9C27B0', '#00BCD4'];
  
  // Determinar el valor máximo para escalar el gráfico
  const maxValue = Math.max(
    ...data.datasets.map(dataset => Math.max(...dataset.data)),
    1 // Mínimo para evitar división por cero
  );
  
  const containerStyle = {
    height,
    width: width || '100%',
    ...style
  };
  
  // En una app real usaríamos SVG para dibujar líneas precisas,
  // aquí simplificamos con una representación visual mediante puntos
  
  return (
    <View>
      <View style={[styles.lineChartContainer, containerStyle]}>
        {/* Renderizar ejes */}
        <View style={styles.axisY}>
          {[0, maxValue / 2, maxValue].map((value, index) => (
            <ThemedText key={index} style={styles.axisLabel}>
              {Math.round(value)}
            </ThemedText>
          ))}
        </View>
        
        {/* Renderizar gráfico */}
        <View style={styles.chartContent}>
          {data.datasets.map((dataset, datasetIndex) => {
            const color = dataset.color || defaultColors[datasetIndex % defaultColors.length];
            
            return (
              <View key={datasetIndex} style={styles.lineChart}>
                {showDots && dataset.data.map((value, index) => (
                  <View 
                    key={index}
                    style={[
                      styles.dataPoint,
                      {
                        backgroundColor: color,
                        bottom: `${(value / maxValue) * 90}%`,
                        left: `${(index / (dataset.data.length - 1)) * 100}%`
                      }
                    ]}
                  />
                ))}
              </View>
            );
          })}
        </View>
      </View>
      
      {/* Etiquetas del eje X */}
      <View style={styles.xAxisLabels}>
        {data.labels.map((label, index) => (
          <ThemedText 
            key={index} 
            style={[
              styles.xAxisLabel, 
              { 
                width: `${100 / data.labels.length}%` 
              }
            ]}
            numberOfLines={1}
          >
            {label}
          </ThemedText>
        ))}
      </View>
      
      {/* Mostrar leyenda si es necesario */}
      {showLegend && (
        <View style={styles.legend}>
          {data.datasets.map((dataset, index) => {
            const color = dataset.color || defaultColors[index % defaultColors.length];
            
            return (
              <View key={index} style={styles.legendItem}>
                <View 
                  style={[
                    styles.legendColor, 
                    {
                      backgroundColor: color
                    }
                  ]}
                />
                <ThemedText style={styles.legendLabel}>
                  {dataset.label || `Dataset ${index + 1}`}
                </ThemedText>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  barChartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: 20,
  },
  axisY: {
    width: 30,
    height: '100%',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingRight: 5,
  },
  axisLabel: {
    fontSize: 10,
    color: '#666',
  },
  chartContent: {
    flex: 1,
    height: '100%',
  },
  barGroup: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 2,
  },
  barContainer: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    paddingHorizontal: 1,
  },
  bar: {
    width: '100%',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  barLabel: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 5,
    color: '#666',
  },
  valuesContainer: {
    flexDirection: 'row',
    marginLeft: 30,
  },
  valueGroup: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  valueContainer: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 1,
  },
  value: {
    fontSize: 10,
    textAlign: 'center',
    color: '#666',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 10,
    paddingHorizontal: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 15,
    marginBottom: 5,
  },
  legendColor: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 5,
  },
  legendLabel: {
    fontSize: 12,
    color: '#666',
  },
  verticalChart: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: '100%',
  },
  horizontalChart: {
    flex: 1,
    height: '100%',
    justifyContent: 'space-evenly',
  },
  horizontalBarGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 25,
    marginVertical: 5,
  },
  horizontalBarsContainer: {
    flex: 1,
    height: '100%',
  },
  horizontalBarWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
  },
  horizontalBar: {
    height: '80%',
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  barValue: {
    fontSize: 10,
    marginLeft: 5,
    color: '#666',
  },
  pieContainer: {
    alignItems: 'center',
  },
  pieChart: {
    borderRadius: 100,
    overflow: 'hidden',
    backgroundColor: '#f0f0f0',
    position: 'relative',
  },
  pieSector: {
    position: 'absolute',
    borderRadius: 5,
  },
  pieLegend: {
    marginTop: 20,
    width: '100%',
  },
  legendLabelPie: {
    fontSize: 12,
    marginBottom: 2,
  },
  legendValue: {
    fontSize: 12,
    fontWeight: '500',
  },
  legendPercentage: {
    fontSize: 11,
    color: '#666',
  },
  legendTextContainer: {
    flex: 1,
  },
  lineChartContainer: {
    flexDirection: 'row',
  },
  lineChart: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  dataPoint: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: -4,
    marginBottom: -4,
  },
  xAxisLabels: {
    flexDirection: 'row',
    marginLeft: 30,
  },
  xAxisLabel: {
    fontSize: 10,
    textAlign: 'center',
    color: '#666',
    paddingHorizontal: 2,
  },
});

export default {
  BarChart,
  PieChart,
  LineChart
};
