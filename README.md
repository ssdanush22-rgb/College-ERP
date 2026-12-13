# College ERP

## Run
    npm install
    npm start

The console prints two links:
- PC     -> http://localhost:3000
- Mobile -> http://<your-pc-ip>:3000  (phone and PC on the same Wi-Fi)

Do not double-click index.html - always open through the server link.
One codebase: the layout switches automatically (sidebar on PC, bottom tab bar + cards on phones).

Staff demo logins (password: pass123): principal1, dean1, hod_cse, teacher1
Students: 485 CSE students (II/III/IV year) are imported from data/students.json on first start.
  Login = Reg No, password = jpr@123 (common initial password). Students are created only from this import.
Set JWT_SECRET env variable before production use.

## Builder
- **Name:** S S Danush
- **GitHub Profile:** https://github.com/ssdanush22-rgb
- **Repository:** https://github.com/ssdanush22-rgb/College-ERP
