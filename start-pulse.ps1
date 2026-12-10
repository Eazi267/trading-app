$root   = "C:\Dev\trading-app"
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$profile = "Profile 1"

# Start the API and the website, each in its own window
Start-Process powershell -ArgumentList "-NoExit","-Command","cd '$root\server'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit","-Command","cd '$root'; npm run dev"

# Give them a few seconds to start, then open the site in that Chrome profile
Start-Sleep -Seconds 6
Start-Process $chrome -ArgumentList "--profile-directory=`"$profile`"","http://localhost:5173"