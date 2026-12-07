import { QuizQuestion } from '../interfaces/quiz.interface';

export const AI_QUESTIONS: QuizQuestion[] = [
  {
    id: '1',
    text: '¿Qué es el Overfitting (Sobreajuste)?',
    options: [
      { value: 'a', label: 'Cuando el modelo aprende el ruido de los datos de entrenamiento' },
      { value: 'b', label: 'Cuando el modelo tiene pocos datos para aprender' },
      { value: 'c', label: 'Una técnica para limpiar datos' },
    ],
    correctAnswer: 'a',
  },
  {
    id: '2',
    text: 'A partir de este conjunto de características, usted quiere predecir el precio del coche: color, km, altura, peso, año, marca, longitud, caja de cambios y tamaño de las ruedas. ¿Cuáles de estas características utilizaría para predecir el precio de un automóvil?',
    options: [
      { value: 'a', label: 'Color, altura y marca' },
      { value: 'b', label: 'Marca, año y km' },
      { value: 'c', label: 'Tamaño de las ruedas y caja de cambios' },
      { value: 'd', label: 'Longitud, peso y marca' },
    ],
    correctAnswer: 'b',
  },
  {
    id: '3',
    text: 'Supongamos que tiene un conjunto de datos de uso de energía para casas con las siguientes columnas: metros cuadrados, ubicación, año de construcción y kilovatios-hora usados por año. ¿Qué tipo de aprendizaje automático utilizaría en este caso?',
    options: [
      { value: 'a', label: 'Aprendizaje no supervisado' },
      { value: 'b', label: 'Aprendizaje supervisado' },
    ],
    correctAnswer: 'b',
  },
  {
    id: '4',
    text: 'Supongamos que tiene un conjunto de datos de vuelos con las siguientes columnas: origen, destino, fecha, aerolínea, hora, precio combustible y precio del billete. Selecciona la opción más adecuada para predecir el precio de un billete de avión:',
    options: [
      { value: 'a', label: 'Regresión' },
      { value: 'b', label: 'Clasificación' },
    ],
    correctAnswer: 'a',
  },
  {
    id: '5',
    text: 'Considera el mismo conjunto de datos de la pregunta anterior. ¿Sería más adecuado utilizar un modelo de clasificación para clasificar el precio del billete en "barato", "medio" y "caro"?',
    options: [
      {
        value: 'a',
        label:
          'Sí, pero primero debemos convertir los valores numéricos de la columna precio del billete en categorías.',
      },
      {
        value: 'b',
        label:
          'No. Los modelos de clasificación solo predicen dos categorías. Este modelo tendría que predecir tres.',
      },
      {
        value: 'c',
        label:
          'No. No es posible crear un modelo de clasificación porque los valores de la columna precio del billete son numéricos, no categóricos.',
      },
    ],
    correctAnswer: 'a',
  },
  {
    id: '6',
    text: 'Si después de entrenar un modelo observas que las predicciones están muy lejos, ¿qué podrías hacer para mejorarlas?',
    options: [
      {
        value: 'a',
        label:
          'Probar con otro enfoque de entrenamiento. Por ejemplo, si usaste un enfoque supervisado, probar con uno no supervisado',
      },
      { value: 'b', label: 'No se puede corregir un modelo cuyas predicciones están muy lejos' },
      {
        value: 'c',
        label: 'Vuelve a entrenar el modelo con un conjunto de datos más grande y diverso',
      },
    ],
    correctAnswer: 'c',
  },
];
