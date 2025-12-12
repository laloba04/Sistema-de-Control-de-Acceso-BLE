#!/bin/bash

# Script to remove sensitive files from git tracking without deleting them
# This is necessary after adding files to .gitignore that were previously committed

echo "🛡️  Removing Firebase service account files from Git tracking (without deleting the files)"
echo "=================================================================="

# Check if files exist
if [ -f ./reactaccess-b345d-firebase-adminsdk-fbsvc-918a286c12.json ]; then
  echo "📄 Found service account in root directory"
  git rm --cached ./reactaccess-b345d-firebase-adminsdk-fbsvc-918a286c12.json
  echo "✅ Removed from Git tracking (file still exists locally)"
else
  echo "❓ Service account file not found in root directory"
fi

if [ -f ./functions/reactaccess-b345d-firebase-adminsdk-fbsvc-918a286c12.json ]; then
  echo "📄 Found service account in functions directory"
  git rm --cached ./functions/reactaccess-b345d-firebase-adminsdk-fbsvc-918a286c12.json
  echo "✅ Removed from Git tracking (file still exists locally)"
else
  echo "❓ Service account file not found in functions directory"
fi

# Check for other possible service account files
echo "🔍 Checking for other potential Firebase service account files..."
find . -name "*firebase-adminsdk*.json" | while read file; do
  if [ -f "$file" ]; then
    echo "📄 Found potential service account: $file"
    git rm --cached "$file" 2>/dev/null && echo "✅ Removed from Git tracking (file still exists locally)" || echo "⚠️ File not tracked by Git"
  fi
done

echo ""
echo "🔒 Firebase service account files have been removed from Git tracking"
echo "They still exist on your local machine for development purposes."
echo ""
echo "⚠️ IMPORTANT: Make sure to update your Firebase functions to use environment variables"
echo "or secret management for service account credentials in production."
echo ""
echo "You can run 'npm run setup-firebase' to configure Firebase credentials securely."
