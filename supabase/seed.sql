-- Dữ liệu MẪU cho máy phát triển. Tên món, giá và lịch diễn đều là ví dụ, sửa trong /admin.
update settings set
  venue_name = 'HUDE', open_hours = '18:00 - 01:00',
  wifi_name = 'HUDE', wifi_password = 'matkhaumau';

insert into tables (name, area, seats, sort)
select n::text, case when n <= 4 then 'Gần sân khấu' when n <= 9 then 'Giữa quán' else 'Quầy bar' end,
  case when n <= 9 then 4 else 2 end, n
from generate_series(1, 12) n;

insert into categories (name, sort) values
  ('Cocktail', 1), ('Bia', 2), ('Không cồn', 3), ('Cà phê và trà', 4), ('Đồ nhắm', 5);

insert into menu_items (category_id, name, description, price, station, sort)
select c.id, x.name, x.descr, x.price, x.station, x.sort
from (values
  ('Cocktail', 'Old Fashioned', 'Bourbon, đường nâu, bitters, vỏ cam', 150000, 'bar', 1),
  ('Cocktail', 'Negroni', 'Gin, Campari, vermouth đỏ', 150000, 'bar', 2),
  ('Cocktail', 'Gin Tonic', 'Gin, tonic, chanh vàng', 130000, 'bar', 3),
  ('Cocktail', 'Mojito', 'Rum trắng, bạc hà, chanh, soda', 130000, 'bar', 4),
  ('Bia', 'Bia lager', 'Chai 330ml', 45000, 'bar', 1),
  ('Bia', 'Bia thủ công IPA', 'Ly 330ml', 90000, 'bar', 2),
  ('Không cồn', 'Soda chanh dây', 'Chanh dây tươi, soda', 60000, 'bar', 1),
  ('Không cồn', 'Nước ép cam', 'Cam vắt tươi', 60000, 'bar', 2),
  ('Cà phê và trà', 'Cà phê sữa đá', 'Phin, sữa đặc', 45000, 'bar', 1),
  ('Cà phê và trà', 'Trà đào cam sả', 'Trà đen, đào, cam, sả', 60000, 'bar', 2),
  ('Đồ nhắm', 'Khoai tây chiên', 'Kèm tương cà và mayonnaise', 60000, 'kitchen', 1),
  ('Đồ nhắm', 'Khô bò', 'Xé sợi, rau răm, đậu phộng', 90000, 'kitchen', 2),
  ('Đồ nhắm', 'Đĩa phô mai và thịt nguội', 'Hai loại phô mai, thịt nguội, bánh mì nướng', 190000, 'kitchen', 3)
) x(cat, name, descr, price, station, sort) join categories c on c.name = x.cat;

insert into option_groups (name, min_select, max_select, sort) values
  ('Đá', 1, 1, 1), ('Độ ngọt', 1, 1, 2), ('Thêm', 0, 3, 3);
insert into options (group_id, name, price_delta, sort)
select g.id, x.name, x.price, x.sort from (values
  ('Đá', 'Đá bình thường', 0, 1), ('Đá', 'Ít đá', 0, 2), ('Đá', 'Không đá', 0, 3),
  ('Độ ngọt', 'Ngọt vừa', 0, 1), ('Độ ngọt', 'Ít ngọt', 0, 2), ('Độ ngọt', 'Không đường', 0, 3),
  ('Thêm', 'Thêm shot rượu', 40000, 1), ('Thêm', 'Thêm chanh', 5000, 2), ('Thêm', 'Thêm soda', 10000, 3)
) x(grp, name, price, sort) join option_groups g on g.name = x.grp;

insert into item_option_groups (item_id, group_id)
select i.id, g.id from menu_items i join categories c on c.id = i.category_id join option_groups g on
  (c.name = 'Cocktail' and g.name = 'Thêm')
  or (c.name in ('Không cồn', 'Cà phê và trà') and g.name in ('Đá', 'Độ ngọt'));

insert into shows (title, performer, description, starts_at) values
  ('Đêm nhạc mộc', 'Ban nhạc HUDE', 'Guitar, cajon và những bài quen. (Lịch mẫu)', date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh' + interval '20 hours 30 minutes'),
  ('Open mic', 'Khách mời', 'Ai cũng lên hát được, đăng ký tại quầy. (Lịch mẫu)', date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh' + interval '2 days 20 hours 30 minutes');

-- Ảnh mẫu lấy từ Unsplash, thay bằng ảnh thật của quán trong /admin/menu. "Khô bò" cố ý chưa có ảnh.
update menu_items m set image_url = '/sample/' || x.file || '.jpg' from (values
  ('Old Fashioned', 'of'), ('Negroni', 'ne'), ('Gin Tonic', 'gt'), ('Mojito', 'mo'), ('Bia lager', 'lager'), ('Bia thủ công IPA', 'ipa'),
  ('Soda chanh dây', 'soda'), ('Nước ép cam', 'cam'), ('Cà phê sữa đá', 'cf2'), ('Trà đào cam sả', 'tea'), ('Khoai tây chiên', 'fries'), ('Đĩa phô mai và thịt nguội', 'cheese')
) x(name, file) where m.name = x.name;

-- Bản dịch mẫu: tiếng Anh và tiếng Quảng Đông (Hong Kong).
update menu_items m set tr = jsonb_build_object('en', jsonb_build_object('name', x.en, 'description', x.den), 'hk', jsonb_build_object('name', x.hk, 'description', x.dhk)) from (values
  ('Old Fashioned', 'Old Fashioned', 'Bourbon, brown sugar, bitters, orange peel', 'Old Fashioned', '波本威士忌、黃糖、苦精、橙皮'),
  ('Negroni', 'Negroni', 'Gin, Campari, red vermouth', 'Negroni', '氈酒、金巴利、紅威末酒'),
  ('Gin Tonic', 'Gin Tonic', 'Gin, tonic, lemon', 'Gin Tonic', '氈酒、湯力水、檸檬'),
  ('Mojito', 'Mojito', 'White rum, mint, lime, soda', 'Mojito', '白冧酒、薄荷、青檸、梳打'),
  ('Bia lager', 'Lager', '330ml bottle', '拉格啤酒', '330ml 樽裝'),
  ('Bia thủ công IPA', 'Craft IPA', '330ml glass', '手工 IPA 啤酒', '330ml 杯裝'),
  ('Soda chanh dây', 'Passion fruit soda', 'Fresh passion fruit, soda', '熱情果梳打', '新鮮熱情果、梳打'),
  ('Nước ép cam', 'Orange juice', 'Freshly squeezed', '鮮榨橙汁', '即叫即榨'),
  ('Cà phê sữa đá', 'Vietnamese iced milk coffee', 'Drip coffee, condensed milk', '越式煉奶凍咖啡', '滴漏咖啡、煉奶'),
  ('Trà đào cam sả', 'Peach, orange and lemongrass tea', 'Black tea, peach, orange, lemongrass', '香茅蜜桃橙茶', '紅茶、蜜桃、橙、香茅'),
  ('Khoai tây chiên', 'French fries', 'With ketchup and mayonnaise', '炸薯條', '配茄汁同蛋黃醬'),
  ('Khô bò', 'Beef jerky', 'Shredded, with Vietnamese herbs and peanuts', '牛肉乾絲', '配越南香草、花生'),
  ('Đĩa phô mai và thịt nguội', 'Cheese and cold cuts board', 'Two cheeses, cold cuts, toasted bread', '芝士凍肉拼盤', '兩款芝士、凍肉、烘麵包')
) x(name, en, den, hk, dhk) where m.name = x.name;

update categories c set tr = jsonb_build_object('en', jsonb_build_object('name', x.en), 'hk', jsonb_build_object('name', x.hk)) from (values
  ('Cocktail', 'Cocktails', '雞尾酒'), ('Bia', 'Beer', '啤酒'), ('Không cồn', 'Alcohol-free', '無酒精飲品'), ('Cà phê và trà', 'Coffee and tea', '咖啡同茶'), ('Đồ nhắm', 'Bar snacks', '佐酒小食')
) x(name, en, hk) where c.name = x.name;
update option_groups g set tr = jsonb_build_object('en', jsonb_build_object('name', x.en), 'hk', jsonb_build_object('name', x.hk)) from (values
  ('Đá', 'Ice', '冰'), ('Độ ngọt', 'Sweetness', '甜度'), ('Thêm', 'Extras', '加料')
) x(name, en, hk) where g.name = x.name;
update options o set tr = jsonb_build_object('en', jsonb_build_object('name', x.en), 'hk', jsonb_build_object('name', x.hk)) from (values
  ('Đá bình thường', 'Regular ice', '正常冰'), ('Ít đá', 'Less ice', '少冰'), ('Không đá', 'No ice', '走冰'),
  ('Ngọt vừa', 'Regular', '正常甜'), ('Ít ngọt', 'Less sweet', '少甜'), ('Không đường', 'No sugar', '走甜'),
  ('Thêm shot rượu', 'Extra shot', '加一份酒'), ('Thêm chanh', 'Extra lime', '加青檸'), ('Thêm soda', 'Extra soda', '加梳打')
) x(name, en, hk) where o.name = x.name;
update shows s set tr = jsonb_build_object('en', jsonb_build_object('title', x.en, 'performer', x.pen, 'description', x.den), 'hk', jsonb_build_object('title', x.hk, 'performer', x.phk, 'description', x.dhk)) from (values
  ('Đêm nhạc mộc', 'Acoustic night', 'HUDE house band', 'Guitar, cajon and songs you know. (Sample listing)', '不插電之夜', 'HUDE 樂隊', '結他、木箱鼓同大家熟悉嘅歌。（示範節目）'),
  ('Open mic', 'Open mic', 'Guest singers', 'Anyone can sing. Sign up at the bar. (Sample listing)', 'Open mic', '嘉賓', '人人都可以上台唱，喺吧枱報名。（示範節目）')
) x(title, en, pen, den, hk, phk, dhk) where s.title = x.title;
