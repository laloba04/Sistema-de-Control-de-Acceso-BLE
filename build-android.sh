#!/bin/bash
# Script to build Android APK with correct Java version

echo "🔧 Setting JAVA_HOME to Java 17..."
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64

echo "☕ Java version:"
$JAVA_HOME/bin/java -version

echo "🏗️  Building Android debug APK..."
cd /home/diego/Escritorio/my-firebase-expo-app
./android/gradlew -p android assembleDebug

echo "✅ Build completed!"
echo "📱 APK location: android/app/build/outputs/apk/debug/app-debug.apk"
