# Rotor Assault: First Contact

Một game trực thăng hành động 3D chơi trực tiếp trên trình duyệt, lấy cảm hứng từ dòng game arcade trực thăng đầu những năm 2000. Đây là dự án độc lập; không sử dụng mã nguồn, hình ảnh, âm thanh, bản đồ hoặc tên thương mại của AirStrike 3D.

## Nội dung bản thử nghiệm

- Một màn chơi dài khoảng 2–4 phút, tùy cách chiến đấu ở khu vực boss.
- Trực thăng 3D low-poly được tạo hoàn toàn bằng code.
- Xe tăng, ụ phòng không, trực thăng địch và boss cuối màn.
- Súng máy, rocket, vật phẩm hồi giáp và bổ sung rocket.
- Hiệu ứng nổ, âm thanh tổng hợp bằng Web Audio API.
- Giao diện HUD, điểm số, màn thắng/thua và tạm dừng.
- Hỗ trợ bàn phím, chuột và điều khiển cảm ứng cơ bản.

## Điều khiển

| Phím | Chức năng |
|---|---|
| W / A / S / D hoặc phím mũi tên | Di chuyển |
| Space hoặc chuột trái | Súng máy |
| R hoặc chuột phải | Bắn rocket |
| P hoặc Esc | Tạm dừng |

## Chạy trên GitHub Pages

1. Tạo một repository mới trên GitHub.
2. Upload toàn bộ các file trong thư mục này lên nhánh `main`.
3. Mở `Settings` → `Pages`.
4. Chọn `Deploy from a branch`.
5. Chọn nhánh `main` và thư mục `/ (root)`.
6. Lưu cài đặt và mở đường link GitHub Pages được cung cấp.

File `index.html` phải nằm ở thư mục gốc của repository.

## Chạy trên máy tính

Do game dùng JavaScript module, cách ổn định nhất là chạy bằng web server cục bộ thay vì nhấp đúp file HTML.

### Python

```bash
python -m http.server 8000
```

Sau đó mở:

```text
http://localhost:8000
```

### Visual Studio Code

Cài extension **Live Server**, nhấp chuột phải vào `index.html`, sau đó chọn **Open with Live Server**.

## Công nghệ

- HTML5
- CSS3
- JavaScript ES Modules
- Three.js 0.185.1 tải từ jsDelivr CDN
- WebGL
- Web Audio API

## Lưu ý

Game cần kết nối Internet trong lần tải trang vì thư viện Three.js được tải từ CDN. Những phiên bản sau có thể đóng gói Three.js trực tiếp trong repository để chơi hoàn toàn độc lập.

## Giấy phép

Mã nguồn dự án được phát hành theo giấy phép MIT. Xem file `LICENSE`.
