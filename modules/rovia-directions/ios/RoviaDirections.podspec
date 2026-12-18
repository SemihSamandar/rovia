Pod::Spec.new do |s|
  s.name           = 'RoviaDirections'
  s.version        = '0.1.0'
  s.summary        = 'Yürüme rotası: Apple MapKit (MKDirections)'
  s.description    = 'Duraklar arasında sokakları izleyen yürüme rotası.'
  s.license        = 'UNLICENSED'
  s.author         = 'ROVIA'
  s.homepage       = 'https://example.invalid/rovia'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MapKit'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,swift}'
end
