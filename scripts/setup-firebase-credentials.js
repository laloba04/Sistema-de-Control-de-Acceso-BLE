/**
 * This script helps set up Firebase Admin SDK credentials securely for production environments
 * 
 * In production environments like Firebase Functions, you should:
 * 1. Use the built-in service account that comes with Firebase Functions (no file needed)
 * 2. OR set environment variables with contents during deployment
 * 
 * For local development:
 * - Keep service account file locally but do not commit
 * - Use an .env file to point to the local path
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

// Create readline interface for command-line prompts
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const ENV_FILE_PATH = path.join(__dirname, '../.env');
const ENV_EXAMPLE_PATH = path.join(__dirname, '../.env.example');

/**
 * Check for environment file and create if needed
 */
function setupEnvFile() {
  try {
    // Check if .env file exists
    if (!fs.existsSync(ENV_FILE_PATH)) {
      console.log('\n📄 Creating .env file from example...');
      
      // Copy from example file if it exists
      if (fs.existsSync(ENV_EXAMPLE_PATH)) {
        fs.copyFileSync(ENV_EXAMPLE_PATH, ENV_FILE_PATH);
        console.log('✅ .env file created from example!');
      } else {
        // Create basic .env file
        fs.writeFileSync(ENV_FILE_PATH, 
          '# Firebase Config\n' +
          'FIREBASE_DATABASE_URL=https://reactaccess-b345d-default-rtdb.europe-west1.firebasedatabase.app\n' +
          'FIREBASE_SERVICE_ACCOUNT_PATH=./your-service-account.json\n'
        );
        console.log('✅ Basic .env file created!');
      }
    } else {
      console.log('📄 .env file already exists!');
    }
  } catch (error) {
    console.error('❌ Error setting up .env file:', error);
  }
}

/**
 * Prompt for service account file path
 */
function promptForServiceAccountPath() {
  rl.question('\n💼 Enter the path to your Firebase service account file (relative to functions folder): ', (filePath) => {
    const fullPath = path.join(__dirname, filePath);
    
    try {
      if (fs.existsSync(fullPath)) {
        console.log(`✅ Service account file found at: ${fullPath}`);
        updateEnvFile('FIREBASE_SERVICE_ACCOUNT_PATH', filePath);
      } else {
        console.error(`❌ Service account file not found at: ${fullPath}`);
        console.log('Please download your Firebase service account key from the Firebase console:');
        console.log('  1. Go to https://console.firebase.google.com/project/_/settings/serviceaccounts/adminsdk');
        console.log('  2. Select your project');
        console.log('  3. Click "Generate new private key"');
        console.log('  4. Save the file to your local machine but do NOT commit it to git');
        
        askToTryAgain();
      }
    } catch (error) {
      console.error('❌ Error checking service account file:', error);
      askToTryAgain();
    }
  });
}

/**
 * Ask user if they want to try again
 */
function askToTryAgain() {
  rl.question('\n🔄 Would you like to try again? (y/n): ', (answer) => {
    if (answer.toLowerCase() === 'y') {
      promptForServiceAccountPath();
    } else {
      console.log('\n⚠️ Remember to set up your service account file before running the application!');
      rl.close();
    }
  });
}

/**
 * Update a value in the .env file
 */
function updateEnvFile(key, value) {
  try {
    // Read .env file
    let envContent = '';
    if (fs.existsSync(ENV_FILE_PATH)) {
      envContent = fs.readFileSync(ENV_FILE_PATH, 'utf8');
    }
    
    // Check if the key exists
    const regex = new RegExp(`^${key}=.*`, 'm');
    if (regex.test(envContent)) {
      // Update existing key
      envContent = envContent.replace(regex, `${key}=${value}`);
    } else {
      // Add new key
      envContent += `\n${key}=${value}`;
    }
    
    // Write back to .env file
    fs.writeFileSync(ENV_FILE_PATH, envContent);
    console.log(`✅ Updated ${key} in .env file`);
    
    // Final instructions
    console.log('\n🔒 Security Best Practices:');
    console.log('  1. NEVER commit service account files to git');
    console.log('  2. Add all *firebase-adminsdk*.json to .gitignore');
    console.log('  3. In production, use environment variables or secret manager');
    console.log('\n✨ Setup complete! You can now run your Firebase functions securely.\n');
    
    rl.close();
  } catch (error) {
    console.error('❌ Error updating .env file:', error);
    rl.close();
  }
}

// Main execution
console.log('📱 Firebase Admin SDK Security Setup 📱');
console.log('=======================================');
setupEnvFile();
promptForServiceAccountPath();
