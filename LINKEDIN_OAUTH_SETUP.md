# LinkedIn OAuth Setup Guide

## Prerequisites

1. **LinkedIn Developer Account**: You need a LinkedIn developer account to create an application.
2. **Supabase Project**: Your Supabase project should be set up and running.

## Step 1: Create LinkedIn Application

1. Go to [LinkedIn Developer Portal](https://developer.linkedin.com/)
2. Click "Create App"
3. Fill in the required information:
   - App name: Your application name
   - LinkedIn Page: Select your company page or create one
   - Privacy policy URL: Your privacy policy URL
   - App logo: Upload your app logo

## Step 2: Configure LinkedIn Application

1. In your LinkedIn app dashboard, go to the "Auth" tab
2. Add these redirect URLs:
   - For development: `https://buzlietnzgkfyguerqpw.supabase.co/auth/v1/callback`
   - For production: `https://yourdomain.com/auth/v1/callback` (replace with your domain)

3. Under "OAuth 2.0 scopes", request access to:
   - `profile` (to access basic profile information)
   - `email` (to access email address)
   - `openid` (for OpenID Connect)

## Step 3: Configure Supabase Auth

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Navigate to **Authentication > Providers**
3. Find **LinkedIn** in the list and click to configure
4. Enable the provider
5. Add your LinkedIn app credentials:
   - **Client ID**: From your LinkedIn app's "Auth" tab
   - **Client Secret**: From your LinkedIn app's "Auth" tab
6. Make sure the **Redirect URL** matches what you added in LinkedIn

## Step 4: Configure URL Settings

1. In Supabase Dashboard, go to **Authentication > URL Configuration**
2. Set your **Site URL** to your application URL:
   - Development: `http://localhost:3000` or your dev URL
   - Production: `https://yourdomain.com`
3. Add **Redirect URLs**:
   - Development: `http://localhost:3000/**`
   - Production: `https://yourdomain.com/**`

## Step 5: Test the Integration

1. Make sure your application is running
2. Navigate to the employee intake page
3. Try connecting LinkedIn - you should be redirected to LinkedIn for authorization
4. After authorization, you should be redirected back to your app with the profile connected

## Troubleshooting

### Common Issues:

1. **"Invalid redirect URI"**
   - Check that your redirect URLs in LinkedIn match those in Supabase
   - Ensure URLs don't have trailing slashes unless consistent everywhere

2. **"Configuration error"**
   - Verify your Client ID and Secret are correctly entered in Supabase
   - Check that the LinkedIn app is not in draft mode

3. **Scopes not working**
   - Make sure you've requested the right scopes in LinkedIn app
   - Some scopes may require LinkedIn review

4. **Profile data not appearing**
   - Check the browser console for errors
   - Verify the LinkedIn API response in the edge function logs

### Edge Function Logs

To debug issues with LinkedIn data processing:

1. Go to [Supabase Functions](https://supabase.com/dashboard/project/buzlietnzgkfyguerqpw/functions/process-cv/logs)
2. Look for logs related to LinkedIn data processing
3. Check for any API errors or data parsing issues

## Security Notes

- Never expose your LinkedIn Client Secret in frontend code
- The integration uses server-side token exchange for security
- LinkedIn profile data is stored encrypted in your Supabase database
- Users can disconnect their LinkedIn at any time

## Support

If you encounter issues:
1. Check the Supabase auth logs
2. Verify your LinkedIn app configuration
3. Ensure all URLs are correctly configured
4. Test with a different LinkedIn account to rule out account-specific issues