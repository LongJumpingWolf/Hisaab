/* Held-out test phrases for the quick-add parser.
   Written BEFORE the dictionary, from how people actually type spending. Row: [text, category, amountRupees, method|null, daysAgo|null].
   null means "do not check that field". Used by tests/smart.test.js to measure real accuracy. */
module.exports = [
  // ---- food
  ['chai 15', 'food', 15], ['masala dosa 120 at saravana', 'food', 120], ['lunch with team 850 card', 'food', 850, 'Card'], ['swiggy order 436', 'food', 436],
  ['starbucks 540 upi', 'food', 540, 'UPI'], ['biryani 320 yesterday', 'food', 320, null, 1], ['pizza night 1100', 'food', 1100], ['dominos 649', 'food', 649],
  ['kfc bucket 799 cash', 'food', 799, 'Cash'], ['maggi 14', 'food', 14], ['cold coffee 180', 'food', 180], ['mcd 250', 'food', 250], ['office canteen 60', 'food', 60],
  ['vada pav 20', 'food', 20], ['paani puri 30', 'food', 30], ['ice cream 90', 'food', 90], ['birthday cake 900', 'food', 900], ['burger king 380', 'food', 380],
  ['haldirams 210', 'food', 210], ['momos 100', 'food', 100], ['breakfast 120', 'food', 120], ['dinner at barbeque nation 3200 card', 'food', 3200, 'Card'],
  ['nashta 80', 'food', 80], ['lassi 40', 'food', 40], ['chole bhature 150', 'food', 150], ['thali 180 kal', 'food', 180, null, 1], ['street food 150', 'food', 150],
  ['sandwich 70 gpay', 'food', 70, 'UPI'], ['pasta 450', 'food', 450], ['ramen 600', 'food', 600], ['tea 10', 'food', 10], ['juice 60', 'food', 60], ['dhaba 400', 'food', 400],
  ['eatsure 299', 'food', 299], ['chaayos 220', 'food', 220], ['coffee with friends 400', 'food', 400], ['cafe 350', 'food', 350], ['bakery 160', 'food', 160],
  ['samosa 20', 'food', 20], ['cutting chai 10', 'food', 10], ['snacks 100', 'food', 100], ['dinner 1200', 'food', 1200], ['lunch 150', 'food', 150],
  ['breakfast 90 upi 2 days ago', 'food', 90, 'UPI', 2], ['zomato 349 3 days ago', 'food', 349, null, 3], ['chai 20 yesterday', 'food', 20, null, 1],
  ['lunch 250 upi', 'food', 250, 'UPI'], ['dinner 900 cash yesterday', 'food', 900, 'Cash', 1], ['kal ka khana 300', 'food', 300, null, 1], ['fifty rupees chai', 'food', 50],
  ['twenty five tea', 'food', 25], ['phonepe 200 chai', 'food', 200, 'UPI'], ['3 coffees 450', 'food', 450], ['chai 3 x 15', 'food', 45], ['dinner for 4 2000', 'food', 2000],
  // ---- transport
  ['uber 340', 'transport', 340], ['ola 210 upi', 'transport', 210, 'UPI'], ['auto 60', 'transport', 60], ['metro 40', 'transport', 40], ['petrol 500', 'transport', 500],
  ['bus ticket 35', 'transport', 35], ['rapido 45', 'transport', 45], ['train ticket 520 irctc', 'transport', 520], ['flight to goa 5600', 'transport', 5600],
  ['indigo 4300', 'transport', 4300], ['fastag recharge 500', 'transport', 500], ['cab to airport 780', 'transport', 780], ['parking 50', 'transport', 50], ['toll 120', 'transport', 120],
  ['diesel 800', 'transport', 800], ['ev charging 250', 'transport', 250], ['bike service 600', 'transport', 600], ['car wash 200', 'transport', 200], ['redbus 899', 'transport', 899],
  ['local train 10', 'transport', 10], ['metro card recharge 200', 'transport', 200], ['uber moto 38', 'transport', 38], ['air india ticket 8800', 'transport', 8800],
  ['auto bhada 70', 'transport', 70], ['petrol bharwaya 300', 'transport', 300], ['cab 450', 'transport', 450], ['taxi 600 cash', 'transport', 600, 'Cash'],
  ['ola outstation 4200', 'transport', 4200], ['tyre puncture 100', 'transport', 100], ['rickshaw 40', 'transport', 40], ['petrol 1,200', 'transport', 1200],
  ['auto 80/-', 'transport', 80], ['uber rs 340', 'transport', 340], ['aaj ka auto 50', 'transport', 50, null, 0], ['parso uber 400', 'transport', 400, null, 2],
  ['paanch sau ka petrol', 'transport', 500], ['last friday cab 450', 'transport', 450],
  // ---- groceries
  ['vegetables 250', 'groceries', 250], ['milk 56', 'groceries', 56], ['bigbasket 1450', 'groceries', 1450], ['blinkit 380', 'groceries', 380], ['zepto 220', 'groceries', 220],
  ['dmart 2300', 'groceries', 2300], ['kirana 600', 'groceries', 600], ['fruits 180', 'groceries', 180], ['eggs 84', 'groceries', 84], ['grocery 900 upi', 'groceries', 900, 'UPI'],
  ['sabzi 120', 'groceries', 120], ['instamart 340', 'groceries', 340], ['atta 450', 'groceries', 450], ['rice 20kg 1200', 'groceries', 1200], ['onions 40', 'groceries', 40],
  ['bread 45', 'groceries', 45], ['curd 30', 'groceries', 30], ['doodh 28', 'groceries', 28], ['ration 1800', 'groceries', 1800], ['tomato 60', 'groceries', 60],
  ['paneer 90', 'groceries', 90], ['country delight 670', 'groceries', 670], ['supermarket 1600 card', 'groceries', 1600, 'Card'], ['oil 180', 'groceries', 180],
  ['cleaning supplies 350', 'groceries', 350], ['detergent 220', 'groceries', 220], ['2 kg tomato 80', 'groceries', 80], ['sabzi do sau', 'groceries', 200],
  ['ek hazaar kirana', 'groceries', 1000], ['debit card 2200 grocery', 'groceries', 2200, 'Card'],
  // ---- fun
  ['movie 450', 'fun', 450], ['pvr 800', 'fun', 800], ['netflix 649', 'fun', 649], ['spotify 119', 'fun', 119], ['bookmyshow 1200', 'fun', 1200], ['concert tickets 2500', 'fun', 2500],
  ['beer 300', 'fun', 300], ['pub 1800', 'fun', 1800], ['cinema 380 upi', 'fun', 380, 'UPI'], ['hotstar 299', 'fun', 299], ['bowling 500', 'fun', 500], ['gaming 250', 'fun', 250],
  ['steam game 999', 'fun', 999], ['club entry 1500', 'fun', 1500], ['ipl tickets 3000', 'fun', 3000], ['prime video 299', 'fun', 299], ['inox 600', 'fun', 600], ['arcade 300', 'fun', 300],
  ['trekking 1800', 'fun', 1800], ['amusement park 1500', 'fun', 1500], ['whisky 1900', 'fun', 1900], ['wine 1200', 'fun', 1200], ['youtube premium 129', 'fun', 129],
  ['standup show 600', 'fun', 600], ['party 2000', 'fun', 2000], ['karaoke 700', 'fun', 700], ['movie 4 tickets 1200', 'fun', 1200],
  // ---- bills
  ['electricity bill 1450', 'bills', 1450], ['wifi 799', 'bills', 799], ['jio recharge 299', 'bills', 299], ['airtel 399', 'bills', 399], ['gas cylinder 903', 'bills', 903],
  ['water bill 200', 'bills', 200], ['broadband 999', 'bills', 999], ['mobile recharge 239', 'bills', 239], ['dth recharge 350', 'bills', 350], ['society maintenance 2500', 'bills', 2500],
  ['insurance premium 12000', 'bills', 12000], ['emi 8500', 'bills', 8500], ['credit card bill 15000', 'bills', 15000], ['lic 5000', 'bills', 5000], ['bsnl 199', 'bills', 199],
  ['tata play 450', 'bills', 450], ['indane 950', 'bills', 950], ['bijli bill 1100', 'bills', 1100], ['property tax 4000', 'bills', 4000], ['vi recharge 299', 'bills', 299],
  ['act fibernet 1100', 'bills', 1100], ['google one 130', 'bills', 130], ['icloud 75', 'bills', 75], ['chatgpt 1650', 'bills', 1650], ['domain renewal 900', 'bills', 900],
  ['netbanking 5000 insurance', 'bills', 5000, 'Other'],
  // ---- health
  ['medicine 350', 'health', 350], ['doctor consultation 600', 'health', 600], ['apollo pharmacy 480', 'health', 480], ['lab test 1200', 'health', 1200], ['gym 1500', 'health', 1500],
  ['dentist 800', 'health', 800], ['blood test 700', 'health', 700], ['1mg 560', 'health', 560], ['pharmeasy 420', 'health', 420], ['physio 700', 'health', 700],
  ['eye checkup 300', 'health', 300], ['protein powder 2500', 'health', 2500], ['cult fit 1200', 'health', 1200], ['vaccination 500', 'health', 500], ['x-ray 400', 'health', 400],
  ['tablets 90', 'health', 90], ['chemist 140', 'health', 140], ['hospital 5000', 'health', 5000], ['yoga class 600', 'health', 600], ['vitamins 450', 'health', 450],
  // ---- shopping
  ['amazon 1299', 'shopping', 1299], ['flipkart 799', 'shopping', 799], ['myntra 2100', 'shopping', 2100], ['shoes 2500', 'shopping', 2500], ['tshirt 599', 'shopping', 599],
  ['jeans 1799', 'shopping', 1799], ['headphones 1999', 'shopping', 1999], ['ajio 1100', 'shopping', 1100], ['nykaa 950', 'shopping', 950], ['decathlon 2200', 'shopping', 2200],
  ['kurta 899', 'shopping', 899], ['laptop bag 1200', 'shopping', 1200], ['phone cover 299', 'shopping', 299], ['charger 499', 'shopping', 499], ['watch 3500', 'shopping', 3500],
  ['perfume 1800', 'shopping', 1800], ['gift for mom 1500', 'shopping', 1500], ['sunglasses 1200', 'shopping', 1200], ['bedsheet 899', 'shopping', 899], ['notebook 120', 'shopping', 120],
  ['furniture 12000', 'shopping', 12000], ['sneakers 3999', 'shopping', 3999], ['ikea 4500', 'shopping', 4500], ['books 650', 'shopping', 650], ['meesho 399', 'shopping', 399],
  ['mobile phone 15999', 'shopping', 15999], ['smartwatch 4999', 'shopping', 4999], ['saree 2400', 'shopping', 2400], ['lipstick 450', 'shopping', 450], ['toys 700', 'shopping', 700],
  ['1.5k shopping', 'shopping', 1500], ['₹450 coffee', 'food', 450], ['paid by card 1800 shopping', 'shopping', 1800, 'Card'], ['cod order 700 amazon', 'shopping', 700, 'Cash'],
  // ---- stay
  ['hotel 3500', 'stay', 3500], ['oyo 1200', 'stay', 1200], ['airbnb 5400', 'stay', 5400], ['hostel 600 per night', 'stay', 600], ['resort booking 12000', 'stay', 12000],
  ['homestay 2500', 'stay', 2500], ['treebo 1800', 'stay', 1800], ['zostel 700', 'stay', 700], ['goa villa 8000', 'stay', 8000], ['guest house 900', 'stay', 900],
  // ---- rent
  ['rent 15000', 'rent', 15000], ['flat rent 22000', 'rent', 22000], ['pg rent 7500', 'rent', 7500], ['room rent 6000', 'rent', 6000], ['house rent 18000 upi', 'rent', 18000, 'UPI'],
  ['security deposit 40000', 'rent', 40000], ['brokerage 15000', 'rent', 15000], ['rent paid 12000', 'rent', 12000], ['kiraya 9000', 'rent', 9000],
  // ---- other
  ['haircut 250', 'other', 250], ['salon 800', 'other', 800], ['laundry 200', 'other', 200], ['tailor 300', 'other', 300], ['donation 500', 'other', 500], ['temple 101', 'other', 101],
  ['tuition fees 3000', 'other', 3000], ['school fee 12000', 'other', 12000], ['udemy course 449', 'other', 449], ['sip 5000', 'other', 5000], ['mutual fund 10000', 'other', 10000],
  ['courier 80', 'other', 80], ['xerox 20', 'other', 20], ['dog food 900', 'other', 900], ['vet 600', 'other', 600], ['maid salary 3000', 'other', 3000], ['tip 50', 'other', 50],
  ['atm withdrawal 2000', 'other', 2000], ['paid ravi 500', 'other', 500], ['urban company 700', 'other', 700], ['plumber 400', 'other', 400],
  ['chai 20 aur samosa 15', 'food', 35]
];
