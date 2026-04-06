// ========================================
// RENT VS BUY CALCULATOR — INDIA
// ========================================

(function () {
  'use strict';

  // --- Theme Toggle ---
  const themeBtn = document.querySelector('[data-theme-toggle]');
  const html = document.documentElement;
  let theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  html.setAttribute('data-theme', theme);
  updateThemeIcon();

  themeBtn.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', theme);
    updateThemeIcon();
    if (chartInstance) renderChart();
  });

  function updateThemeIcon() {
    themeBtn.innerHTML = theme === 'dark'
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }

  // --- Helpers ---
  function fmt(n) {
    if (Math.abs(n) >= 1e7) return '₹' + (n / 1e7).toFixed(2) + ' Cr';
    if (Math.abs(n) >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' L';
    return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  function fmtShort(n) {
    if (Math.abs(n) >= 1e7) return '₹' + (n / 1e7).toFixed(1) + 'Cr';
    if (Math.abs(n) >= 1e5) return '₹' + (n / 1e5).toFixed(1) + 'L';
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }

  function getVal(id) {
    return parseFloat(document.getElementById(id).value) || 0;
  }

  // --- EMI Calculation ---
  function calcEMI(principal, annualRate, tenureYears) {
    const r = annualRate / 12 / 100;
    const n = tenureYears * 12;
    if (r === 0) return principal / n;
    return principal * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
  }

  // --- Loan Amortization for a given year ---
  function getLoanSchedule(principal, annualRate, tenureYears) {
    const r = annualRate / 12 / 100;
    const n = tenureYears * 12;
    const emi = calcEMI(principal, annualRate, tenureYears);
    const schedule = [];
    let balance = principal;

    for (let year = 1; year <= tenureYears; year++) {
      let yearInterest = 0;
      let yearPrincipal = 0;
      for (let m = 0; m < 12; m++) {
        const interest = balance * r;
        const principalPart = emi - interest;
        yearInterest += interest;
        yearPrincipal += principalPart;
        balance -= principalPart;
        if (balance < 0) balance = 0;
      }
      schedule.push({
        year,
        interest: yearInterest,
        principal: yearPrincipal,
        balance: Math.max(0, balance),
        totalPaid: emi * 12,
      });
    }
    return schedule;
  }

  // --- Tax Benefits (India) ---
  function calcTaxBenefits(interestPaid, principalPaid, regime) {
    if (regime === 'new') {
      // New regime: No Section 80C or 24(b) deductions for housing
      return { section24: 0, section80c: 0, total: 0 };
    }
    // Old regime
    const section24 = Math.min(interestPaid, 200000); // Max ₹2L
    const section80c = Math.min(principalPaid, 150000); // Max ₹1.5L
    // Assumed 30% tax bracket for ₹25+ LPA
    const taxSaved = (section24 + section80c) * 0.3;
    return { section24, section80c, total: taxSaved };
  }

  // --- Main Calculation ---
  let chartInstance = null;
  let chartData = null;

  function calculate() {
    const age = getVal('age');
    const monthlyIncome = getVal('monthly-income');
    const savings = getVal('savings');
    const existingEMI = getVal('existing-emi');
    const propertyPrice = getVal('property-price');
    const downPaymentPct = getVal('down-payment-pct');
    const loanInterest = getVal('loan-interest');
    const loanTenure = getVal('loan-tenure');
    const registrationPct = getVal('registration-pct');
    const appreciationRate = getVal('property-appreciation');
    const maintenance = getVal('maintenance');
    const propertyTaxAnnual = getVal('property-tax-annual');
    const monthlyRent = getVal('monthly-rent');
    const rentIncrease = getVal('rent-increase');
    const rentDeposit = getVal('rent-deposit');
    const investmentReturn = getVal('investment-return');
    const inflation = getVal('inflation');
    const taxRegime = document.getElementById('tax-regime').value;
    const stayDuration = getVal('stay-duration');

    // Derived values
    const downPayment = propertyPrice * (downPaymentPct / 100);
    const loanAmount = propertyPrice - downPayment;
    const registrationCost = propertyPrice * (registrationPct / 100);
    const totalUpfront = downPayment + registrationCost;
    const emi = calcEMI(loanAmount, loanInterest, loanTenure);
    const loanSchedule = getLoanSchedule(loanAmount, loanInterest, loanTenure);

    // Update dynamic labels
    document.getElementById('property-price-label').textContent = fmtShort(propertyPrice);
    document.getElementById('down-payment-label').textContent = fmt(downPayment);
    document.getElementById('years-label').textContent = stayDuration;

    // --- Year by year calculation ---
    const yearlyData = [];
    let totalRentPaid = 0;
    let totalBuyCost = 0;
    let totalInterestPaid = 0;
    let totalPrincipalPaid = 0;
    let totalTaxBenefit = 0;
    let investmentBalance = 0; // For rent scenario: savings difference invested

    // In rent scenario: the savings that would have gone to down payment + registration go to investment
    const rentInvestmentSeed = totalUpfront - rentDeposit; // Start with the diff
    investmentBalance = Math.max(0, rentInvestmentSeed);

    const buyData = [];
    const rentData = [];

    for (let y = 1; y <= stayDuration; y++) {
      const currentRent = monthlyRent * Math.pow(1 + rentIncrease / 100, y - 1);
      const yearRent = currentRent * 12;
      totalRentPaid += yearRent;

      // Property value
      const propertyValue = propertyPrice * Math.pow(1 + appreciationRate / 100, y);

      // Loan balance
      const loanYear = y <= loanTenure ? loanSchedule[y - 1] : null;
      const loanBalance = loanYear ? loanYear.balance : 0;
      const yearInterest = loanYear ? loanYear.interest : 0;
      const yearPrincipal = loanYear ? loanYear.principal : 0;

      totalInterestPaid += yearInterest;
      totalPrincipalPaid += yearPrincipal;

      // Maintenance inflates
      const yearMaintenance = maintenance * 12 * Math.pow(1 + inflation / 100, y - 1);
      const yearPropertyTax = propertyTaxAnnual * Math.pow(1 + inflation / 100, y - 1);

      // Tax benefits
      const taxBenefit = calcTaxBenefits(yearInterest, yearPrincipal, taxRegime);
      totalTaxBenefit += taxBenefit.total;

      // Monthly buying cost
      const monthlyBuyCost = (loanYear ? emi : 0)
        + (maintenance * Math.pow(1 + inflation / 100, y - 1))
        + (propertyTaxAnnual / 12 * Math.pow(1 + inflation / 100, y - 1));

      // Monthly renting cost
      const monthlyRentCost = currentRent;

      // Difference: if renting is cheaper, invest the difference
      const monthlyDiff = monthlyBuyCost - monthlyRentCost;
      const monthlyInvestReturn = investmentReturn / 12 / 100;

      for (let m = 0; m < 12; m++) {
        investmentBalance *= (1 + monthlyInvestReturn);
        if (monthlyDiff > 0) {
          investmentBalance += monthlyDiff;
        } else {
          investmentBalance += monthlyDiff; // Subtracts if renting costs more
          if (investmentBalance < 0) investmentBalance = 0;
        }
      }

      totalBuyCost += (loanYear ? emi * 12 : 0) + yearMaintenance + yearPropertyTax;

      // Home equity = property value - loan balance
      const homeEquity = propertyValue - loanBalance;

      // Net worth: Buying = equity, Renting = investment balance + deposit returned
      const buyNetWorth = homeEquity;
      const rentNetWorth = investmentBalance + rentDeposit;

      buyData.push(buyNetWorth);
      rentData.push(rentNetWorth);

      yearlyData.push({
        year: y,
        rent: currentRent,
        propertyValue,
        loanBalance,
        homeEquity,
        investmentBalance: investmentBalance + rentDeposit,
        yearInterest,
        yearPrincipal,
        taxBenefit: taxBenefit.total,
      });
    }

    // --- Capital Gains Tax on Sale (for buying) ---
    const finalPropertyValue = propertyPrice * Math.pow(1 + appreciationRate / 100, stayDuration);
    // LTCG: 12.5% flat on gains (post Budget 2024 — no indexation)
    const capitalGain = finalPropertyValue - propertyPrice;
    const ltcgTax = capitalGain > 0 ? capitalGain * 0.125 : 0;
    const finalLoanBalance = stayDuration <= loanTenure ? loanSchedule[stayDuration - 1].balance : 0;
    const netBuyingWealth = finalPropertyValue - finalLoanBalance - ltcgTax;

    // Renting: investment balance + deposit back
    const netRentingWealth = investmentBalance + rentDeposit;
    // LTCG on equity: 12.5% above ₹1.25L exemption
    const investmentGain = Math.max(0, investmentBalance - Math.max(0, rentInvestmentSeed));
    const equityLTCG = Math.max(0, (investmentGain - 125000)) * 0.125;
    const netRentingWealthAfterTax = netRentingWealth - equityLTCG;

    const buyWins = netBuyingWealth > netRentingWealthAfterTax;
    const advantage = Math.abs(netBuyingWealth - netRentingWealthAfterTax);

    // --- Update UI ---

    // Verdict
    const verdictCard = document.getElementById('verdict-card');
    const verdictTag = document.getElementById('verdict-tag');
    const verdictTitle = document.getElementById('verdict-title');
    const verdictDetail = document.getElementById('verdict-detail');

    verdictCard.className = 'verdict-card ' + (buyWins ? 'buy-wins' : 'rent-wins');
    verdictTag.textContent = buyWins ? 'BUYING WINS' : 'RENTING WINS';
    verdictTitle.textContent = (buyWins ? 'Buying' : 'Renting + Investing') + ' builds ' + fmt(advantage) + ' more wealth';
    verdictDetail.textContent = `Over ${stayDuration} years, ${buyWins ? 'buying' : 'renting and investing the difference'} creates a stronger financial position${buyWins ? '' : ', assuming you invest the savings consistently'}.`;

    // Metrics
    document.getElementById('metric-emi').textContent = fmt(emi);
    document.getElementById('metric-emi-sub').textContent = `+ ${fmt(existingEMI)}/mo car loan = ${fmt(emi + existingEMI)} total EMIs`;
    document.getElementById('metric-rent').textContent = fmt(monthlyRent);
    document.getElementById('metric-rent-sub').textContent = `Will be ${fmt(monthlyRent * Math.pow(1 + rentIncrease / 100, stayDuration - 1))}/mo in year ${stayDuration}`;
    document.getElementById('metric-buy-cost').textContent = fmt(totalBuyCost + totalUpfront);
    document.getElementById('metric-buy-cost-sub').textContent = `Down payment ${fmt(downPayment)} + Registration ${fmt(registrationCost)} + EMIs + Maintenance`;
    document.getElementById('metric-rent-cost').textContent = fmt(totalRentPaid + rentDeposit);
    document.getElementById('metric-rent-cost-sub').textContent = `Total rent over ${stayDuration} years (deposit refundable)`;

    // Bar chart
    const maxBar = Math.max(netBuyingWealth, netRentingWealthAfterTax);
    document.getElementById('bar-buy').style.width = (netBuyingWealth / maxBar * 100) + '%';
    document.getElementById('bar-rent').style.width = (netRentingWealthAfterTax / maxBar * 100) + '%';
    document.getElementById('bar-buy-value').textContent = fmt(netBuyingWealth);
    document.getElementById('bar-rent-value').textContent = fmt(netRentingWealthAfterTax);
    document.getElementById('buy-breakdown').innerHTML = `Property: ${fmt(finalPropertyValue)} — Loan balance: ${fmt(finalLoanBalance)} — LTCG tax: ${fmt(ltcgTax)} — Tax benefits saved: ${fmt(totalTaxBenefit)}`;
    document.getElementById('rent-breakdown').innerHTML = `Investment corpus: ${fmt(investmentBalance)} + Deposit: ${fmt(rentDeposit)} — LTCG tax: ${fmt(equityLTCG)}`;

    // Affordability
    const affordItems = document.getElementById('affordability-items');
    const emiToIncome = ((emi + existingEMI) / monthlyIncome * 100);
    const canAffordDownPayment = savings >= totalUpfront;
    const shortfall = totalUpfront - savings;
    const emiAffordable = emiToIncome <= 50;
    const emiComfortable = emiToIncome <= 40;

    affordItems.innerHTML = `
      <div class="afford-item ${canAffordDownPayment ? 'pass' : 'fail'}">
        <span class="afford-icon">${canAffordDownPayment ? '✓' : '✗'}</span>
        <span>${canAffordDownPayment
          ? `You have ${fmt(savings)} — enough for ${fmt(totalUpfront)} upfront (down payment + registration).`
          : `You need ${fmt(totalUpfront)} upfront, but have only ${fmt(savings)}. Shortfall: ${fmt(shortfall)}.`}</span>
      </div>
      <div class="afford-item ${emiAffordable ? (emiComfortable ? 'pass' : 'warn') : 'fail'}">
        <span class="afford-icon">${emiAffordable ? (emiComfortable ? '✓' : '⚠') : '✗'}</span>
        <span>Total EMIs (home + car) = ${fmt(emi + existingEMI)}/mo = ${emiToIncome.toFixed(0)}% of income. ${
          emiComfortable ? 'Comfortable (under 40%).' :
          emiAffordable ? 'Tight — banks allow up to 50%, but 40% is safer.' :
          'Too high — banks may reject. Reduce property price or increase tenure.'}</span>
      </div>
      <div class="afford-item ${(monthlyIncome - emi - existingEMI - maintenance) > 20000 ? 'pass' : 'warn'}">
        <span class="afford-icon">${(monthlyIncome - emi - existingEMI - maintenance) > 20000 ? '✓' : '⚠'}</span>
        <span>After all EMIs + maintenance, you'd have ${fmt(monthlyIncome - emi - existingEMI - maintenance)}/mo left for living expenses.</span>
      </div>
      <div class="afford-item ${savings - totalUpfront > 100000 ? 'pass' : 'warn'}">
        <span class="afford-icon">${savings - totalUpfront > 100000 ? '✓' : '⚠'}</span>
        <span>Emergency fund after purchase: ${fmt(Math.max(0, savings - totalUpfront))}. ${savings - totalUpfront > 100000 ? 'Adequate.' : 'Low — keep 3-6 months expenses as buffer.'}</span>
      </div>
    `;

    // Year by Year Table
    const tbody = document.getElementById('yearly-body');
    tbody.innerHTML = '';
    yearlyData.forEach(d => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${d.year}</td>
        <td>${fmtShort(d.rent)}</td>
        <td>${fmtShort(d.propertyValue)}</td>
        <td>${fmtShort(d.loanBalance)}</td>
        <td>${fmtShort(d.homeEquity)}</td>
        <td>${fmtShort(d.investmentBalance)}</td>
      `;
      tbody.appendChild(tr);
    });

    // Tax Benefits
    const taxGrid = document.getElementById('tax-grid');
    if (taxRegime === 'new') {
      taxGrid.innerHTML = `
        <div class="tax-item" style="grid-column: 1 / -1;">
          <div class="tax-item-label">New Tax Regime</div>
          <div class="tax-item-value" style="font-size:14px; font-weight:500;">No home loan tax deductions available under the New Tax Regime. Switch to Old Regime to see potential savings of up to ₹1.05L/year.</div>
        </div>
      `;
    } else {
      const firstYearBenefit = calcTaxBenefits(
        loanSchedule[0].interest,
        loanSchedule[0].principal,
        taxRegime
      );
      taxGrid.innerHTML = `
        <div class="tax-item">
          <div class="tax-item-label">Section 24(b) — Interest Deduction</div>
          <div class="tax-item-value">${fmt(firstYearBenefit.section24)}/yr</div>
          <div class="tax-item-detail">Max ₹2,00,000 for self-occupied</div>
        </div>
        <div class="tax-item">
          <div class="tax-item-label">Section 80C — Principal Repayment</div>
          <div class="tax-item-value">${fmt(firstYearBenefit.section80c)}/yr</div>
          <div class="tax-item-detail">Max ₹1,50,000 (shared with PPF, ELSS etc.)</div>
        </div>
        <div class="tax-item">
          <div class="tax-item-label">Est. Tax Saved (Year 1)</div>
          <div class="tax-item-value">${fmt(firstYearBenefit.total)}/yr</div>
          <div class="tax-item-detail">Assuming 30% tax bracket</div>
        </div>
        <div class="tax-item">
          <div class="tax-item-label">Total Tax Saved (${stayDuration} years)</div>
          <div class="tax-item-value">${fmt(totalTaxBenefit)}</div>
          <div class="tax-item-detail">Cumulative tax benefit</div>
        </div>
      `;
    }

    // Insights
    const insightsDiv = document.getElementById('insights');
    const insights = [];

    // Breakeven year
    for (let i = 0; i < buyData.length; i++) {
      if (buyData[i] > rentData[i] && (i === 0 || buyData[i - 1] <= rentData[i - 1])) {
        insights.push(`Buying breaks even with renting around year ${i + 1}. Before that, renting + investing builds more wealth.`);
        break;
      }
    }

    // Rental yield
    const rentalYield = (monthlyRent * 12 / propertyPrice * 100).toFixed(1);
    insights.push(`Rental yield on this property is ${rentalYield}%. If below 3%, it's typically better to rent and invest the difference.`);

    // EMI vs Rent
    if (emi > monthlyRent * 2) {
      insights.push(`Your EMI (${fmt(emi)}) is more than double your rent (${fmt(monthlyRent)}). The extra money invested could compound significantly.`);
    }

    // Downpayment shortfall
    if (!canAffordDownPayment) {
      insights.push(`You're short by ${fmt(shortfall)} for the down payment + registration. At your savings rate, this could take ${Math.ceil(shortfall / (monthlyIncome * 0.3))} months to accumulate.`);
    }

    // Car loan impact
    if (existingEMI > 0) {
      insights.push(`Your ₹7L car loan adds ${fmt(existingEMI)}/mo to your obligations. Consider waiting until the car loan is cleared — this frees up EMI capacity and improves loan eligibility.`);
    }

    // Age factor
    if (age <= 30) {
      insights.push(`At ${age}, you have time on your side. Even delaying a purchase by 3-5 years while building a larger corpus could be advantageous — compounding in equity can outpace property appreciation in the early years.`);
    }

    // Property price to income ratio
    const priceToIncome = propertyPrice / (monthlyIncome * 12);
    if (priceToIncome > 5) {
      insights.push(`This property costs ${priceToIncome.toFixed(1)}x your annual income. Financial advisors recommend keeping it under 4-5x for comfortable servicing.`);
    }

    insightsDiv.innerHTML = insights.map(i => `<div class="insight">${i}</div>`).join('');

    // Chart
    chartData = { buyData, rentData, stayDuration };
    renderChart();
  }

  // --- Chart ---
  function renderChart() {
    if (!chartData) return;
    const { buyData, rentData, stayDuration } = chartData;
    const ctx = document.getElementById('chart').getContext('2d');

    const isDark = html.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    const textColor = isDark ? '#8a8a84' : '#6b6b65';
    const buyColor = isDark ? '#34d399' : '#0d6e4f';
    const rentColor = isDark ? '#7baaf7' : '#3b5998';

    if (chartInstance) chartInstance.destroy();

    chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: Array.from({ length: stayDuration }, (_, i) => `Yr ${i + 1}`),
        datasets: [
          {
            label: 'Buying (Equity)',
            data: buyData,
            borderColor: buyColor,
            backgroundColor: isDark ? 'rgba(52,211,153,0.08)' : 'rgba(13,110,79,0.08)',
            borderWidth: 2.5,
            fill: true,
            tension: 0.3,
            pointRadius: 0,
            pointHoverRadius: 5,
          },
          {
            label: 'Renting + Investing',
            data: rentData,
            borderColor: rentColor,
            backgroundColor: isDark ? 'rgba(123,170,247,0.08)' : 'rgba(59,89,152,0.08)',
            borderWidth: 2.5,
            fill: true,
            tension: 0.3,
            pointRadius: 0,
            pointHoverRadius: 5,
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: textColor,
              font: { family: "'General Sans', sans-serif", size: 12 },
              usePointStyle: true,
              padding: 16,
            }
          },
          tooltip: {
            backgroundColor: isDark ? '#1a1a18' : '#ffffff',
            titleColor: isDark ? '#d4d4cf' : '#1a1a18',
            bodyColor: isDark ? '#8a8a84' : '#6b6b65',
            borderColor: isDark ? '#2e2e2b' : '#ddddd5',
            borderWidth: 1,
            padding: 12,
            titleFont: { family: "'General Sans', sans-serif", weight: '600' },
            bodyFont: { family: "'JetBrains Mono', monospace", size: 12 },
            callbacks: {
              label: function (context) {
                return context.dataset.label + ': ' + fmt(context.parsed.y);
              }
            }
          }
        },
        scales: {
          x: {
            grid: { color: gridColor },
            ticks: { color: textColor, font: { family: "'General Sans', sans-serif", size: 11 } }
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback: v => fmtShort(v)
            }
          }
        }
      }
    });
  }

  // --- Event Listeners ---
  const allInputs = document.querySelectorAll('input, select');
  allInputs.forEach(input => {
    input.addEventListener('input', debounce(calculate, 150));
    input.addEventListener('change', calculate);
  });

  function debounce(fn, ms) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  // Initial calculation
  calculate();
})();
