# Expense Tracker

A responsive expense tracker to record daily spending, set a monthly budget and see where your money goes with charts.

**Live demo:** _add your GitHub Pages / Netlify link here_

![Screenshot](screenshot.png)

## Features

- Add, edit and delete expenses (with **Undo** after deleting)
- 8 categories with colour-coded icons
- Monthly view: browse previous months
- Summary cards: total spent, number of transactions, top category, daily average
- Monthly budget with a progress bar that turns yellow at 80% and red when over budget
- Doughnut chart of spending by category, bar chart of the last 6 months (Chart.js)
- Search, filter by category and sort by date or amount
- Export all expenses to a CSV file (opens in Excel / Google Sheets)
- Form validation with helpful error messages
- Dark / light mode
- All data saved in the browser with localStorage
- "Load sample data" button for a quick demo
- Fully responsive on mobile, tablet and desktop

## Tech Stack

- HTML5
- CSS3
- JavaScript (ES6+)
- Bootstrap 5 and Bootstrap Icons
- Chart.js 4

## Run Locally

1. Clone the repository
   ```bash
   git clone https://github.com/<your-username>/expense-tracker.git
   ```
2. Open `index.html` in your browser, or use the VS Code **Live Server** extension.

## Project Structure

```
expense-tracker/
├── index.html   # Page layout (Bootstrap)
├── style.css    # Custom styles
├── script.js    # Logic: CRUD, filters, charts, budget, CSV export, localStorage
└── README.md
```

## What I Learned

- Create, read, update and delete (CRUD) with plain JavaScript
- Array methods: `filter`, `map`, `reduce`, `sort`
- Saving and loading data with localStorage
- Drawing and updating charts with Chart.js
- Generating and downloading a CSV file in the browser
- Preventing XSS by inserting user text with `textContent`
- Handling dates correctly in local time
- Form validation with Bootstrap

## Future Improvements

- Income tracking and savings balance
- Recurring expenses (rent, subscriptions)
- Import from CSV
- Spring Boot + MySQL backend with user login, so data syncs across devices